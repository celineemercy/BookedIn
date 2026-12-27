begin;

insert into auth.users (id, email) values ('e1111111-1111-4111-8111-111111111111', 'mfa-admin@example.invalid');
update public.profiles set role = 'admin' where id = 'e1111111-1111-4111-8111-111111111111';
insert into public.businesses (owner_id, slug, name, category, area, address, description, lat, lng, status)
values ('e1111111-1111-4111-8111-111111111111', 'mfa-draft', 'MFA Draft', 'Salon', 'Jakarta', 'Test address', 'Test fixture', -6.2, 106.8, 'draft');
update public.platform_settings set enabled = true where key = 'admin_mfa_required';
set local role authenticated;
set local request.jwt.claim.sub = 'e1111111-1111-4111-8111-111111111111';
set local request.jwt.claims = '{"aal":"aal1"}';
do $$ begin
  if public.is_admin() or public.is_seller() then raise exception 'AAL1 admin privilege leak'; end if;
  if exists (select 1 from public.businesses where status = 'draft') then raise exception 'AAL1 admin can read drafts'; end if;
end $$;
set local request.jwt.claims = '{"aal":"aal2"}';
do $$ begin
  if not public.is_admin() or not public.is_seller() then raise exception 'AAL2 admin was denied'; end if;
  if not exists (select 1 from public.businesses where status = 'draft') then raise exception 'AAL2 admin cannot read drafts'; end if;
end $$;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
do $$ begin
  if public.is_admin() then raise exception 'MFA elevated a buyer to admin'; end if;
end $$;

rollback;
