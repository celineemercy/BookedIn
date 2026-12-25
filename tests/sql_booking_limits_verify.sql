-- Run after sql_booking_verify.sql on the disposable database.
begin;

update public.bookings set status = 'expired', created_at = now() - interval '25 hours';
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';

do $$
declare
  business constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  service constant uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  first_slot constant timestamptz := ((now() at time zone 'Asia/Jakarta')::date
    + interval '7 days 9 hours') at time zone 'Asia/Jakarta';
  request_ids uuid[] := '{}';
  request_id uuid;
begin
  for i in 0..2 loop
    request_ids := array_append(request_ids, public.create_booking(
      business, service, first_slot + i * interval '1 hour', 'Quota Test'));
  end loop;

  begin
    perform public.create_booking(business, service, first_slot + interval '3 hours', 'Quota Test');
    raise exception 'Fourth pending booking was accepted';
  exception when raise_exception then
    if sqlerrm <> 'Pending booking limit reached' then raise; end if;
  end;

  update public.bookings set status = 'cancelled_by_customer' where id = request_ids[1];
  update public.bookings set expires_at = now() - interval '1 minute' where id = request_ids[2];

  for i in 3..9 loop
    request_id := public.create_booking(business, service,
      first_slot + interval '1 day' + (i - 3) * interval '1 hour', 'Quota Test');
    update public.bookings set status = 'cancelled_by_customer' where id = request_id;
  end loop;

  begin
    perform public.create_booking(business, service, first_slot + interval '3 hours', 'Quota Test');
    raise exception 'Eleventh booking in the window was accepted';
  exception when raise_exception then
    if sqlerrm <> 'Daily booking request limit reached' then raise; end if;
  end;

  update public.bookings set created_at = now() - interval '24 hours 1 minute' where id = request_ids[1];
  perform public.create_booking(business, service, first_slot + interval '3 hours', 'Quota Test');
end $$;

rollback;
