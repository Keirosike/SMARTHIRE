-- Run with: npx --no-install supabase db query --remote --read-only --file docs/database-preflight.sql
select
  current_user as execution_role,
  current_setting('server_version_num')::integer as postgres_version,
  (select count(*) from auth.users) as auth_user_count,
  to_regprocedure('auth.uid()') is not null as auth_uid_exists,
  to_regclass('supabase_migrations.schema_migrations') is not null as migration_history_exists,
  array(
    select name
    from unnest(array['public.profiles', 'public.companies', 'public.company_members']) as names(name)
    where to_regclass(name) is not null
  ) as existing_tables,
  array(
    select name
    from unnest(array['public.profile_role', 'public.account_status']) as names(name)
    where to_regtype(name) is not null
  ) as existing_types,
  to_regnamespace('smarthire_private') is not null as private_schema_exists,
  array(
    select tgname::text
    from pg_trigger
    where tgrelid = 'auth.users'::regclass and not tgisinternal
    order by tgname
  ) as existing_auth_triggers,
  current_setting('pgrst.db_schemas', true) as data_api_schemas_if_set;
