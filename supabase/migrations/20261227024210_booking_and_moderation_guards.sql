create function public.transition_booking(p_booking_id uuid, p_action text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  booking public.bookings%rowtype;
  actor uuid := auth.uid();
  checked_at timestamptz;
  next_status text;
  reason text := nullif(trim(p_reason), '');
begin
  if actor is null then raise exception 'Booking not found' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('accept', 'decline', 'cancel_customer', 'cancel_seller', 'complete')
    or length(reason) > 500 then
    raise exception 'Invalid booking action' using errcode = '22023';
  end if;

  select b.* into booking
  from public.bookings b join public.businesses shop on shop.id = b.business_id
  where b.id = p_booking_id and (
    (p_action = 'cancel_customer' and b.customer_id = actor)
    or (p_action <> 'cancel_customer' and shop.owner_id = actor and public.is_seller())
  ) for update of b;
  if not found then raise exception 'Booking not found' using errcode = '42501'; end if;
  checked_at := clock_timestamp();

  if p_action in ('accept', 'decline') and booking.status = 'pending' and booking.expires_at > checked_at then
    next_status := case when p_action = 'accept' then 'accepted' else 'declined' end;
  elsif p_action = 'cancel_customer' and (
    (booking.status = 'pending' and booking.starts_at > checked_at)
    or (booking.status = 'accepted' and booking.starts_at >= checked_at + interval '12 hours')
  ) then
    next_status := 'cancelled_by_customer';
  elsif p_action = 'cancel_seller' and booking.status = 'accepted' and reason is not null then
    next_status := 'cancelled_by_seller';
  elsif p_action = 'complete' and booking.status = 'accepted' and booking.ends_at <= checked_at then
    next_status := 'completed';
  else
    raise exception 'Booking transition unavailable' using errcode = '55000';
  end if;

  update public.bookings
  set status = next_status, updated_at = checked_at,
    cancellation_reason = case when p_action in ('cancel_customer', 'cancel_seller') then reason end
  where id = booking.id;
end;
$$;
revoke execute on function public.transition_booking(uuid, text, text) from public, anon;
grant execute on function public.transition_booking(uuid, text, text) to authenticated;

create or replace function public.get_busy_slots(p_business_ids uuid[], p_from timestamptz, p_to timestamptz)
returns table (business_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_business_ids is null or cardinality(p_business_ids) > 50
    or p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
    or p_to <= p_from or p_to > p_from + interval '744 hours' then
    raise exception 'Invalid availability query bounds' using errcode = '22023';
  end if;
  return query
    select b.business_id, b.starts_at, b.ends_at
    from public.bookings b join public.businesses shop on shop.id = b.business_id
    where b.business_id = any(p_business_ids) and shop.status = 'published'
      and (b.status = 'accepted' or (b.status = 'pending' and b.expires_at > now()))
      and b.ends_at > p_from and b.starts_at < p_to;
end;
$$;

revoke execute on function public.create_profile(), public.enqueue_booking_emails(),
  public.sync_profile_role_flags(), public.prevent_profile_role_escalation()
  from public, anon, authenticated;

create table public.review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews on delete cascade,
  reporter_id uuid references auth.users on delete set null,
  legacy boolean not null default false,
  reason text not null,
  reported_at timestamptz not null default now(),
  resolved_at timestamptz
);
alter table public.review_reports enable row level security;
revoke all on public.review_reports from public, anon, authenticated;
grant select on public.review_reports to service_role;
create unique index review_reports_open_source on public.review_reports (review_id, reporter_id)
  where resolved_at is null and reporter_id is not null;
create unique index review_reports_legacy_source on public.review_reports (review_id, reported_at)
  where legacy;
create index review_reports_reporter_time on public.review_reports (reporter_id, reported_at);

insert into public.review_reports (review_id, reason, reported_at, legacy)
select id, report_reason, reported_at, true from public.reviews
where report_reason is not null and reported_at is not null;

-- Keep writes from the previous application version during the rollout.
create function public.preserve_legacy_review_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.reported_at is not null and new.report_reason is not null then
    insert into public.review_reports (review_id, reason, reported_at, legacy)
    values (new.id, new.report_reason, new.reported_at, true) on conflict do nothing;
  elsif old.reported_at is not null then
    update public.review_reports set resolved_at = now() where review_id = new.id and resolved_at is null;
  end if;
  return new;
end;
$$;
create trigger review_legacy_report_write after update of reported_at, report_reason on public.reviews
for each row execute function public.preserve_legacy_review_report();
revoke execute on function public.preserve_legacy_review_report() from public, anon, authenticated;

create function public.file_review_report(p_review_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); cleaned text := trim(p_reason);
begin
  if actor is null or cleaned is null or length(cleaned) not between 5 and 500 then
    raise exception 'Invalid review report' using errcode = '22023';
  end if;
  perform 1 from public.profiles where id = actor for update;
  if not found then raise exception 'Invalid review report' using errcode = '22023'; end if;
  perform 1 from public.reviews where id = p_review_id and visible for update;
  if not found then raise exception 'Review not found' using errcode = '42501'; end if;
  if exists (select 1 from public.review_reports
    where review_id = p_review_id and reporter_id = actor and resolved_at is null) then return; end if;
  if (select count(*) from public.review_reports where reporter_id = actor
    and reported_at >= now() - interval '24 hours') >= 10 then
    raise exception 'Review report limit reached' using errcode = '54000';
  end if;
  insert into public.review_reports (review_id, reporter_id, reason) values (p_review_id, actor, cleaned);
end;
$$;
revoke execute on function public.file_review_report(uuid, text) from public, anon;
grant execute on function public.file_review_report(uuid, text) to authenticated;

create function public.resolve_review_reports(p_review_id uuid, p_hide boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() or p_hide is null then raise exception 'Moderation unavailable' using errcode = '42501'; end if;
  update public.reviews set visible = not p_hide, reported_at = null, report_reason = null where id = p_review_id;
  if not found then raise exception 'Review not found' using errcode = '42501'; end if;
  update public.review_reports set resolved_at = now() where review_id = p_review_id and resolved_at is null;
end;
$$;
revoke execute on function public.resolve_review_reports(uuid, boolean) from public, anon;
grant execute on function public.resolve_review_reports(uuid, boolean) to authenticated;

alter table public.email_outbox add column quarantined_at timestamptz;
create or replace function public.claim_email_batch(p_limit integer default 20)
returns setof public.email_outbox language plpgsql security definer set search_path = '' as $$
begin
  return query
  with chosen as (
    select id from public.email_outbox
    where sent_at is null and quarantined_at is null and next_attempt_at <= now()
      and (claimed_until is null or claimed_until <= now())
    order by created_at, id limit least(greatest(p_limit, 1), 50) for update skip locked
  )
  update public.email_outbox e
  set claimed_until = now() + interval '2 minutes', claim_id = gen_random_uuid()
  from chosen where e.id = chosen.id returning e.*;
end;
$$;

create table public.business_photos (
  id uuid primary key,
  business_id uuid not null references public.businesses on delete cascade,
  object_path text not null unique
);
alter table public.business_photos enable row level security;
revoke all on public.business_photos from public, anon, authenticated;
grant select on public.business_photos to service_role;
create index business_photos_business_id on public.business_photos (business_id);

create function public.attach_private_business_photo(
  p_business_id uuid, p_owner_id uuid, p_photo_id uuid, p_kind text, p_path text
) returns void language plpgsql security definer set search_path = '' as $$
declare inserted uuid;
begin
  if p_kind is null or p_kind not in ('cover', 'gallery') or p_path is null
    or p_path not in (
      p_business_id::text || '/' || p_kind || '-' || p_photo_id::text || '.jpg',
      p_business_id::text || '/' || p_kind || '-' || p_photo_id::text || '.png',
      p_business_id::text || '/' || p_kind || '-' || p_photo_id::text || '.webp'
    ) then raise exception 'Invalid photo path'; end if;
  perform 1 from public.businesses where id = p_business_id and owner_id = p_owner_id for update;
  if not found then raise exception 'Business unavailable'; end if;
  if exists (select 1 from public.business_photos
    where id = p_photo_id and business_id = p_business_id and object_path = p_path) then return; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'business-image-uploads'
    and name = p_path and created_at > clock_timestamp() - interval '24 hours') then
    raise exception 'Photo upload expired';
  end if;

  insert into public.business_photos(id, business_id, object_path)
  values (p_photo_id, p_business_id, p_path) on conflict (id) do nothing returning id into inserted;
  if inserted is null then raise exception 'Photo ID already in use'; end if;
  perform public.attach_business_photo(p_business_id, p_owner_id, p_kind, '/api/business-photos/' || p_photo_id);
end;
$$;
revoke execute on function public.attach_private_business_photo(uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.attach_private_business_photo(uuid, uuid, uuid, text, text) to service_role;

create function public.find_abandoned_business_photos()
returns table (object_path text) language sql stable security definer set search_path = '' as $$
  select object.name from storage.objects object
  left join public.business_photos photo on photo.object_path = object.name
  left join public.businesses business on business.id = photo.business_id
  where object.bucket_id = 'business-image-uploads' and object.created_at <= now() - interval '24 hours'
    and not coalesce(
      business.cover_url = '/api/business-photos/' || photo.id
      or '/api/business-photos/' || photo.id = any(business.gallery_urls), false
    )
  order by object.created_at limit 20;
$$;
revoke execute on function public.find_abandoned_business_photos() from public, anon, authenticated;
grant execute on function public.find_abandoned_business_photos() to service_role;
