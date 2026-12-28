create function public.get_public_business_ratings(p_business_ids uuid[])
returns table (business_id uuid, rating numeric, review_count bigint)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_business_ids is null or cardinality(p_business_ids) > 50 then
    raise exception 'Invalid rating query bounds' using errcode = '22023';
  end if;
  return query
    select r.business_id, avg(r.rating), count(*)
    from public.reviews r join public.businesses b on b.id = r.business_id
    where r.visible and b.status = 'published' and r.business_id = any(p_business_ids)
    group by r.business_id;
end;
$$;
revoke execute on function public.get_public_business_ratings(uuid[]) from public;
grant execute on function public.get_public_business_ratings(uuid[]) to anon, authenticated;
