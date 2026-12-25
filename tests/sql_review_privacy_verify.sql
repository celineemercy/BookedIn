-- Run after sql_booking_verify.sql on the disposable database.
begin;

insert into public.reviews (booking_id, business_id, customer_id, rating, body, reported_at, report_reason)
select id, business_id, customer_id, 5, 'Public review', now(), 'Private report'
from public.bookings where customer_id = '11111111-1111-4111-8111-111111111111' limit 1;

set local role anon;
select id, business_id, rating, body, visible, created_at from public.reviews;
do $$ begin
  if (select count(*) from public.reviews) <> 1 then raise exception 'Expected a public review'; end if;
end $$;
reset role;

do $$
declare api_role text; private_column text;
begin
  foreach api_role in array array['anon', 'authenticated'] loop
    foreach private_column in array array['booking_id', 'customer_id', 'reported_at', 'report_reason'] loop
      if has_column_privilege(api_role, 'public.reviews', private_column, 'SELECT') then
        raise exception '% has access to %', api_role, private_column;
      end if;
    end loop;
  end loop;
end $$;

set local role service_role;
do $$ begin
  if (select count(booking_id) from public.reviews where customer_id = '11111111-1111-4111-8111-111111111111') <> 1
    or (select count(*) from public.reviews where report_reason = 'Private report' and reported_at is not null) <> 1 then
    raise exception 'Expected the buyer and moderator server reads to work';
  end if;
end $$;

rollback;
