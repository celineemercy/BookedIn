-- Safe before the application rollout. The legacy detail page selects customer_id.
revoke select on public.reviews from public, anon;
grant select (id, business_id, customer_id, rating, body, visible, created_at)
  on public.reviews to anon;
