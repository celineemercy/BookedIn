-- Run in a disposable database after applying the migrations.
begin;

do $$
declare
  session_id constant uuid := '11111111-1111-4111-8111-111111111111';
  bucket_start constant timestamptz := date_trunc('minute', statement_timestamp());
  source_ip constant text := 'ip:' || repeat('1', 64);
  recorded integer;
begin
  if has_function_privilege('anon', 'public.record_product_event(text,uuid,text)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.record_product_event(text,uuid,text)', 'EXECUTE')
    or not has_function_privilege('service_role', 'public.record_product_event(text,uuid,text)', 'EXECUTE') then
    raise exception 'Expected server-only analytics recording';
  end if;

  insert into public.product_event_rate_limits(window_start, source_key, hits)
  values (bucket_start - interval '6 minutes', source_ip, 30);

  for i in 1..30 loop
    if public.record_product_event('home_viewed', session_id, source_ip) <> 0 then
      raise exception 'Source was limited before 30 events';
    end if;
  end loop;
  if public.record_product_event('home_viewed', '22222222-2222-4222-8222-222222222222', source_ip)
    not between 1 and 60 then
    raise exception 'Source limit did not apply across different sessions';
  end if;
  if (select hits from public.product_event_rate_limits where source_key = 'global' and window_start = bucket_start) <> 30 then
    raise exception 'Rejected source consumed global capacity';
  end if;
  if exists (select 1 from public.product_event_rate_limits where window_start < bucket_start - interval '5 minutes') then
    raise exception 'Expired counter was not removed';
  end if;

  update public.product_event_rate_limits set hits = 599 where window_start = bucket_start and source_key = 'global';
  if public.record_product_event('home_viewed', session_id, 'session:' || session_id) <> 0 then
    raise exception 'The 600th event was rejected';
  end if;
  if public.record_product_event('home_viewed', session_id, 'ip:' || repeat('2', 64)) not between 1 and 60 then
    raise exception 'Global limit did not apply to an independent source';
  end if;
  select count(*) into recorded from public.product_events where anonymous_session = session_id::text;
  if recorded <> 31 then raise exception 'Rejected requests were recorded'; end if;
end $$;

rollback;
