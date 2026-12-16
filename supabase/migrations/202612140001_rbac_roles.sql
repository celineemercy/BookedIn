-- Add explicit RBAC role column (buyer, seller, admin) to profiles
-- Default is always 'buyer'; self-escalation from client sessions is blocked.

alter table public.profiles
  add column if not exists role text not null default 'buyer'
  check (role in ('buyer', 'seller', 'admin'));

-- Backfill existing profiles safely
update public.profiles
set role = 'admin'
where is_admin = true;

update public.profiles p
set role = 'seller'
where p.role = 'buyer'
  and p.is_admin = false
  and exists (
    select 1 from public.businesses b where b.owner_id = p.id
  );

-- Keep is_admin and role consistent on insert/update
create or replace function public.sync_profile_role_flags()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role = 'admin' then
    new.is_admin := true;
  else
    new.is_admin := false;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_sync_role_flags on public.profiles;
create trigger profiles_sync_role_flags
before insert or update of role, is_admin on public.profiles
for each row execute function public.sync_profile_role_flags();

-- Block any non-service-role session from changing role or is_admin
create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('request.jwt.claim.role', true) in ('anon', 'authenticated') then
    if new.role is distinct from old.role or new.is_admin is distinct from old.is_admin then
      raise exception 'Role changes require a trusted server workflow' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_prevent_role_escalation on public.profiles;
create trigger profiles_prevent_role_escalation
before update on public.profiles
for each row execute function public.prevent_profile_role_escalation();

-- Ensure new signups ALWAYS start as buyer (ignore any user metadata role/is_admin)
create or replace function public.create_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles(id, display_name, role, is_admin)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', ''),
    'buyer',
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Role helper functions for RLS
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_admin = true
  );
$$;

create or replace function public.is_seller()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(
    select 1 from public.profiles
    where id = auth.uid() and role in ('seller', 'admin')
  );
$$;

-- Tighten RLS policies so only sellers/admins can read unpublished/owned business data
drop policy if exists businesses_read on public.businesses;
create policy businesses_read on public.businesses
for select to anon, authenticated
using (
  status = 'published'
  or (owner_id = auth.uid() and public.is_seller())
  or public.is_admin()
);

drop policy if exists services_read on public.services;
create policy services_read on public.services
for select to anon, authenticated
using (
  exists(
    select 1 from public.businesses b
    where b.id = business_id
      and (b.status = 'published' or (b.owner_id = auth.uid() and public.is_seller()) or public.is_admin())
  )
);

drop policy if exists hours_read on public.weekly_hours;
create policy hours_read on public.weekly_hours
for select to anon, authenticated
using (
  exists(
    select 1 from public.businesses b
    where b.id = business_id
      and (b.status = 'published' or (b.owner_id = auth.uid() and public.is_seller()) or public.is_admin())
  )
);

drop policy if exists blocks_read on public.date_blocks;
create policy blocks_read on public.date_blocks
for select to anon, authenticated
using (
  exists(
    select 1 from public.businesses b
    where b.id = business_id
      and (b.status = 'published' or (b.owner_id = auth.uid() and public.is_seller()) or public.is_admin())
  )
);

drop policy if exists bookings_read on public.bookings;
create policy bookings_read on public.bookings
for select to authenticated
using (
  customer_id = auth.uid()
  or public.is_admin()
  or (
    public.is_seller()
    and exists(select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid())
  )
);

-- Ensure client roles still cannot directly mutate profiles or businesses
revoke insert, update, delete on public.profiles from anon, authenticated;
revoke insert, update, delete on public.businesses from anon, authenticated;
