create table public.booking_request_guards (
  customer_id uuid primary key references auth.users(id) on delete cascade,
  last_requested_at timestamptz not null
);
alter table public.booking_request_guards enable row level security;
revoke all on public.booking_request_guards from public, anon, authenticated;

create index bookings_customer_created_idx on public.bookings (customer_id, created_at);
create index bookings_customer_pending_idx on public.bookings (customer_id, expires_at)
  where status = 'pending';

create function public.enforce_booking_request_limits() returns trigger
language plpgsql security definer set search_path = '' as $$
declare checked_at timestamptz;
begin
  -- Serialize submissions for the same account, including across businesses.
  insert into public.booking_request_guards (customer_id, last_requested_at)
  values (new.customer_id, clock_timestamp())
  on conflict (customer_id) do update set last_requested_at = clock_timestamp()
  returning last_requested_at into checked_at;

  if exists (
    select 1 from public.bookings
    where customer_id = new.customer_id and status = 'pending' and expires_at > checked_at
    offset 2
  ) then
    raise exception 'Pending booking limit reached';
  end if;

  if exists (
    select 1 from public.bookings
    where customer_id = new.customer_id and created_at > checked_at - interval '24 hours'
    offset 9
  ) then
    raise exception 'Daily booking request limit reached';
  end if;

  new.created_at := checked_at;
  return new;
end;
$$;

create trigger booking_quota_guard before insert on public.bookings
for each row when (new.status = 'pending') execute function public.enforce_booking_request_limits();
revoke execute on function public.enforce_booking_request_limits() from public, anon, authenticated;
