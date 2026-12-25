create table public.product_event_rate_limits (
  window_start timestamptz not null,
  source_key text not null,
  hits integer not null,
  primary key (window_start, source_key)
);

alter table public.product_event_rate_limits enable row level security;
revoke all on public.product_event_rate_limits from public, anon, authenticated;

-- Return zero for a recorded event, or the number of seconds until the next window.
create function public.record_product_event(p_event_name text, p_session_id uuid, p_source_key text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  bucket_start timestamptz := date_trunc('minute', statement_timestamp());
  total_hits integer;
  source_hits integer;
begin
  if p_source_key is null or p_source_key !~ '^(ip:[0-9a-f]{64}|session:[0-9a-f-]{36})$' then
    raise exception 'Invalid analytics source';
  end if;

  insert into public.product_event_rate_limits (window_start, source_key, hits)
  values (bucket_start, 'global', 0)
  on conflict (window_start, source_key) do nothing;

  -- Lock the shared minute bucket before updating either count. A rejected
  -- source does not consume global capacity or write an event.
  select hits into total_hits from public.product_event_rate_limits
  where window_start = bucket_start and source_key = 'global' for update;

  if total_hits < 600 then
    insert into public.product_event_rate_limits as counters (window_start, source_key, hits)
    values (bucket_start, p_source_key, 1)
    on conflict (window_start, source_key) do update set hits = counters.hits + 1
      where counters.hits < 30
    returning hits into source_hits;

    if source_hits is not null then
      if total_hits = 0 then
        delete from public.product_event_rate_limits
        where window_start < bucket_start - interval '5 minutes';
      end if;
      update public.product_event_rate_limits set hits = total_hits + 1
      where window_start = bucket_start and source_key = 'global';
      insert into public.product_events (event_name, anonymous_session)
      values (p_event_name, p_session_id::text);
      return 0;
    end if;
  end if;

  return greatest(1, ceil(extract(epoch from bucket_start + interval '1 minute' - clock_timestamp()))::integer);
end;
$$;

revoke execute on function public.record_product_event(text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_product_event(text, uuid, text) to service_role;
