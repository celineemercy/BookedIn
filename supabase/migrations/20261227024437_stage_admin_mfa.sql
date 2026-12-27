-- Turn this on after the replacement operator has reached AAL2 in production.
insert into public.platform_settings (key, enabled) values ('admin_mfa_required', false)
on conflict (key) do nothing;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin' and p.is_admin
  ) and (
    auth.jwt() ->> 'aal' = 'aal2'
    or not coalesce((select enabled from public.platform_settings where key = 'admin_mfa_required'), true)
  ) is true;
$$;

create or replace function public.is_seller()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'seller'
  ) or public.is_admin();
$$;
