-- One-time production ledger repair. This does not replay migrations.
do $repair$
declare matched integer;
begin
  lock table supabase_migrations.schema_migrations in exclusive mode;
  create temporary table bookedin_legacy_aliases (remote_version text, local_name text, fingerprint text) on commit drop;
  insert into bookedin_legacy_aliases values
    ('20261214031346','202610170001_marketplace','5d30aaa03e8935d491e07bbfb1bcd50b861f2b3a81a59558b290a6ceccc2d8db'),
    ('20261214031349','202610170002_public_availability','a005e15e5b92873b127d8cea36f9f22b1ef46d2d711c90bbd299d183656db845'),
    ('20261214031352','202610170003_reviews_and_outbox','2653b56946b7dfacf04eb18cedc42618dff270aaa1059adf3009a8e40a199068'),
    ('20261214031354','202610170004_business_contact','ba3cf741b7e016cb1258d73234a9175e7b3fac302947cabd9c15ce273292fa8b'),
    ('20261214031357','202610170005_booking_launch_gate','df536b8b02bbf2f30a5154e94ca939f9e3bc95ac9366b5168c12e9b4d51d3b49'),
    ('20261214031400','202610170006_schedule_guards','cbda0ab3fe7cd1248832b6bd54e4108583769f98c9c7ccebe3fe5063fd99e2f1'),
    ('20261214031403','202610170007_one_business_per_owner','04b708b05cf8a4d3c1f1b85a0f5ce92c510aabfc397caaf5a176505881abd4b1'),
    ('20261214031406','202610170008_demo_access','d71abc2898178a1a13efa96be65bbc423e9c61650228f843f8a60e4d4f3bd326'),
    ('20261214031452','202610170009_background_extensions','c22f6e411acc0d1f4cfe8ee58abed563f1f4883c09131bc64f21ac6606fbc666');

  select count(*) into matched from supabase_migrations.schema_migrations m
  join bookedin_legacy_aliases a on m.version = a.remote_version and m.name = a.local_name
  where encode(sha256(convert_to(regexp_replace(array_to_string(m.statements, ''), '[[:space:];]+', '', 'g'), 'UTF8')), 'hex') = a.fingerprint;
  if matched <> 9 or exists (
    select 1 from supabase_migrations.schema_migrations m
    where m.version = '202612140001' or m.version in (select split_part(local_name, '_', 1) from bookedin_legacy_aliases)
  ) then raise exception 'Production migration aliases differ from their verified baseline'; end if;

  if (select count(*) from pg_catalog.pg_policies where schemaname = 'public' and tablename in
    ('businesses','services','weekly_hours','date_blocks','bookings') and qual like '%is_seller%') <> 5
    or not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and conname = 'profiles_role_check')
    or (select count(*) from pg_trigger where tgrelid = 'public.profiles'::regclass
      and tgname in ('profiles_sync_role_flags','profiles_prevent_role_escalation') and tgenabled = 'O') <> 2
    or exists (select 1 from public.profiles where is_admin is distinct from (role = 'admin'))
    then raise exception 'Live role migration invariant failed'; end if;

  create table supabase_migrations.bookedin_ledger_backup_20261227 as
    select * from supabase_migrations.schema_migrations;
  revoke all on supabase_migrations.bookedin_ledger_backup_20261227 from public, anon, authenticated, service_role;
  if exists (
    (select * from supabase_migrations.schema_migrations except select * from supabase_migrations.bookedin_ledger_backup_20261227)
    union all
    (select * from supabase_migrations.bookedin_ledger_backup_20261227 except select * from supabase_migrations.schema_migrations)
  ) then raise exception 'The migration ledger backup could not be verified'; end if;

  update supabase_migrations.schema_migrations m
  set version = split_part(a.local_name, '_', 1), name = substr(a.local_name, 14)
  from bookedin_legacy_aliases a where m.version = a.remote_version;
  insert into supabase_migrations.schema_migrations(version, name, statements)
  values ('202612140001', 'rbac_roles', array[]::text[]);
end
$repair$;
