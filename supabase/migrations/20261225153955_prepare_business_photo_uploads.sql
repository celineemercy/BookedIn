insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('business-image-uploads', 'business-image-uploads', false, 5242880,
  array['image/jpeg', 'image/png', 'image/webp']);

create function public.attach_business_photo(
  p_business_id uuid, p_owner_id uuid, p_kind text, p_url text
) returns void language plpgsql set search_path = '' as $$
declare business public.businesses%rowtype;
begin
  select * into business from public.businesses
  where id = p_business_id and owner_id = p_owner_id for update;
  if not found then raise exception 'Business unavailable'; end if;

  if p_kind = 'gallery' then
    if p_url = any(business.gallery_urls) then return; end if;
    if cardinality(business.gallery_urls) >= 5 then raise exception 'Gallery is full'; end if;
    business.gallery_urls := array_append(business.gallery_urls, p_url);
  elsif p_kind = 'cover' then
    if p_url = business.cover_url then return; end if;
    business.cover_url := p_url;
  else
    raise exception 'Invalid photo kind';
  end if;

  update public.businesses
  set cover_url = business.cover_url, gallery_urls = business.gallery_urls,
    status = case when business.status = 'published' then 'pending_review' else business.status end,
    updated_at = now()
  where id = business.id;
end;
$$;

revoke execute on function public.attach_business_photo(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.attach_business_photo(uuid, uuid, text, text) to service_role;
