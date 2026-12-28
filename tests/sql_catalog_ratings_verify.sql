begin;

insert into public.reviews (booking_id, business_id, customer_id, rating, body, visible)
select id, business_id, customer_id, rating, 'Fixture', rating <> 1
from (
  select b.*, row_number() over (order by b.id) as rating from public.bookings b
  where b.business_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' limit 3
) fixture;

set local role anon;
do $$
declare summary record;
begin
  select * into strict summary from public.get_public_business_ratings(array['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid]);
  if summary.rating <> 2.5 or summary.review_count <> 2 then
    raise exception 'Catalog aggregate included a hidden rating';
  end if;
  begin
    perform public.get_public_business_ratings(array_fill('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid, array[51]));
    raise exception 'Oversized rating query was accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;

rollback;
