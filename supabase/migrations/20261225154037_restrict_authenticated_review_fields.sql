-- Apply after deploying the public, buyer and admin review query changes.
revoke select on public.reviews from anon, authenticated;
revoke select (customer_id) on public.reviews from anon;
grant select (id, business_id, rating, body, visible, created_at)
  on public.reviews to anon, authenticated;

grant select on public.reviews to service_role;
