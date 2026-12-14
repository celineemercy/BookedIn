-- Demo businesses remain visible in the public catalog, but only listed buyers
-- may request their slots. Keep this table private and populate it from SQL editor.
alter table public.businesses add column is_demo boolean not null default false;

create table public.demo_buyer_emails (
  email text primary key check (email = lower(trim(email)))
);
alter table public.demo_buyer_emails enable row level security;
revoke all on public.demo_buyer_emails from public, anon, authenticated;

create function public.enforce_demo_booking_access() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare verified_email text;
begin
  if not exists (select 1 from public.businesses where id = new.business_id and is_demo) then
    return new;
  end if;
  if auth.uid() is null or auth.uid() <> new.customer_id then
    raise exception 'Demo booking is limited to designated accounts' using errcode = '42501';
  end if;
  select lower(email) into verified_email from auth.users
  where id = auth.uid() and email_confirmed_at is not null;
  if verified_email is null or not exists (
    select 1 from public.demo_buyer_emails where email = verified_email
  ) then
    raise exception 'Demo booking is limited to designated accounts' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger booking_demo_access before insert on public.bookings
for each row execute function public.enforce_demo_booking_access();
revoke execute on function public.enforce_demo_booking_access() from public, anon, authenticated;
