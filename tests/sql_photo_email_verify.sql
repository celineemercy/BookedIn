-- Run after sql_booking_verify.sql on the disposable database.
begin;

do $$
declare
  business constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  owner_id constant uuid := '22222222-2222-4222-8222-222222222222';
  claimed public.email_outbox;
  reclaimed public.email_outbox;
begin
  if has_function_privilege('authenticated', 'public.attach_business_photo(uuid,uuid,text,text)', 'EXECUTE')
    or has_function_privilege('anon', 'public.attach_business_photo(uuid,uuid,text,text)', 'EXECUTE') then
    raise exception 'Photo attachment RPC is exposed to clients';
  end if;
  if not exists (select 1 from storage.buckets
    where id = 'business-image-uploads' and not public and file_size_limit = 5242880) then
    raise exception 'Expected a private staging bucket with the advertised size limit';
  end if;

  perform public.attach_business_photo(business, owner_id, 'cover', 'https://example.com/cover.jpg');
  for i in 1..5 loop
    perform public.attach_business_photo(business, owner_id, 'gallery', 'https://example.com/gallery-' || i || '.jpg');
  end loop;
  perform public.attach_business_photo(business, owner_id, 'gallery', 'https://example.com/gallery-5.jpg');
  begin
    perform public.attach_business_photo(business, owner_id, 'gallery', 'https://example.com/gallery-6.jpg');
    raise exception 'A sixth gallery photo was attached';
  exception when raise_exception then
    if sqlerrm <> 'Gallery is full' then raise; end if;
  end;
  begin
    perform public.attach_business_photo(business, '11111111-1111-4111-8111-111111111111',
      'cover', 'https://example.com/rejected.jpg');
    raise exception 'A non-owner attached a cover';
  exception when raise_exception then
    if sqlerrm <> 'Business unavailable' then raise; end if;
  end;
  if not exists (select 1 from public.businesses where id = business and status = 'pending_review'
    and cover_url = 'https://example.com/cover.jpg' and cardinality(gallery_urls) = 5) then
    raise exception 'Photo attachment did not preserve moderation or idempotency';
  end if;

  select * into strict claimed from public.claim_email_batch(1);
  if claimed.claim_id is null or claimed.claimed_until <= now() then
    raise exception 'Expected a live email claim';
  end if;
  update public.email_outbox set claimed_until = now() - interval '1 second' where id = claimed.id;
  select * into strict reclaimed from public.claim_email_batch(1);
  if claimed.id <> reclaimed.id or claimed.claim_id = reclaimed.claim_id then
    raise exception 'Reclaimed email did not receive a new claim identity';
  end if;
end $$;

rollback;
