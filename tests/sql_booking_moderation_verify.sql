begin;

-- Seed one isolated moderation case and one old unreferenced private object.
insert into public.reviews (id, booking_id, customer_id, business_id, rating, body)
select 'eeeeeeee-1111-4111-8111-111111111111', id, customer_id, business_id, 5, 'Fixture'
from public.bookings where customer_id = '11111111-1111-4111-8111-111111111111' limit 1;
insert into storage.objects(bucket_id, name, created_at) values
  ('business-image-uploads', 'old-unreferenced.jpg', now() - interval '25 hours'),
  ('business-image-uploads', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cover-eeeeeeee-2222-4222-8222-222222222222.jpg', now());
select public.attach_private_business_photo('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '22222222-2222-4222-8222-222222222222', 'eeeeeeee-2222-4222-8222-222222222222', 'cover',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cover-eeeeeeee-2222-4222-8222-222222222222.jpg');

do $$ begin
  if not exists (select 1 from public.businesses where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    and cover_url='/api/business-photos/eeeeeeee-2222-4222-8222-222222222222' and status='pending_review')
    then raise exception 'Draft photo was not registered privately'; end if;
  if (select array_agg(object_path) from public.find_abandoned_business_photos()) is distinct from array['old-unreferenced.jpg']
    then raise exception 'Unexpected private photo cleanup candidates'; end if;
  if has_table_privilege('anon', 'public.business_photos', 'SELECT') or
    has_table_privilege('authenticated', 'public.review_reports', 'SELECT')
    then raise exception 'Private metadata exposed to client role'; end if;
end $$;

update public.businesses set status='published' where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
update public.bookings set expires_at=now() - interval '5 seconds'
where customer_id='11111111-1111-4111-8111-111111111111' and status='pending';
do $$ begin
  if exists (select 1 from public.get_busy_slots(array['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid], now(), now() + interval '4 days'))
    then raise exception 'Expired pending booking still hides a slot'; end if;
  begin
    perform public.get_busy_slots(array['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid], now(), now() + interval '32 days');
    raise exception 'Unbounded availability accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select public.file_review_report('eeeeeeee-1111-4111-8111-111111111111', 'First report');
select public.file_review_report('eeeeeeee-1111-4111-8111-111111111111', 'Duplicate report');
do $$ begin
  begin
    perform public.transition_booking(gen_random_uuid(), 'unknown');
    raise exception 'Invalid booking action accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;
set local request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select public.file_review_report('eeeeeeee-1111-4111-8111-111111111111', 'Second report');
do $$ begin
  begin
    perform public.resolve_review_reports('eeeeeeee-1111-4111-8111-111111111111', true);
    raise exception 'Seller moderated a review';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$ begin
  if (select array_agg(reason order by reason) from public.review_reports where review_id='eeeeeeee-1111-4111-8111-111111111111')
    is distinct from array['First report','Second report'] then raise exception 'Review reports did not preserve separate reasons'; end if;
end $$;

update public.email_outbox set quarantined_at = now() where sent_at is null;
do $$ begin
  if exists (select 1 from public.claim_email_batch(20)) then raise exception 'Quarantined email was claimed'; end if;
end $$;

rollback;
