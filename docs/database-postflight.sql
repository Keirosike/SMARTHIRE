-- Run after an approved push using the linked project's read-only SQL command.
with target_tables as (
  select oid, relname, relowner, relrowsecurity
  from pg_class
  where relnamespace = 'public'::regnamespace
    and relname in ('profiles', 'companies', 'company_members')
), api_roles(role_name) as (
  values ('anon'), ('authenticated'), ('service_role')
)
select
  (select count(*) from auth.users u where not exists (
    select 1 from public.profiles p where p.id = u.id
  )) as auth_users_without_profiles,
  (select coalesce(jsonb_object_agg(role::text, total), '{}'::jsonb)
   from (select role, count(*) as total from public.profiles group by role) counts
  ) as profiles_by_role,
  (select jsonb_agg(jsonb_build_object(
    'table', relname, 'owner', pg_get_userbyid(relowner), 'rls', relrowsecurity
  ) order by relname) from target_tables) as table_security,
  (select jsonb_agg(jsonb_build_object(
    'table', tablename, 'policy', policyname, 'operation', cmd,
    'roles', roles, 'using', qual, 'with_check', with_check
  ) order by tablename, policyname)
   from pg_policies where schemaname = 'public'
     and tablename in ('profiles', 'companies', 'company_members')
  ) as policies,
  (select jsonb_agg(jsonb_build_object(
    'role', role_name, 'table', relname,
    'select', has_table_privilege(role_name, oid, 'SELECT'),
    'delete', has_table_privilege(role_name, oid, 'DELETE'),
    'truncate', has_table_privilege(role_name, oid, 'TRUNCATE'),
    'insert_columns', array(
      select a.attname::text from pg_attribute a
      where a.attrelid = oid and a.attnum > 0 and not a.attisdropped
        and has_column_privilege(role_name, oid, a.attnum, 'INSERT')
      order by a.attnum
    ),
    'update_columns', array(
      select a.attname::text from pg_attribute a
      where a.attrelid = oid and a.attnum > 0 and not a.attisdropped
        and has_column_privilege(role_name, oid, a.attnum, 'UPDATE')
      order by a.attnum
    )
  ) order by role_name, relname) from target_tables cross join api_roles) as api_grants,
  (select jsonb_agg(jsonb_build_object(
    'function', proname, 'owner', pg_get_userbyid(proowner),
    'security_definer', prosecdef, 'settings', proconfig,
    'anon_execute', has_function_privilege('anon', oid, 'EXECUTE'),
    'authenticated_execute', has_function_privilege('authenticated', oid, 'EXECUTE'),
    'service_role_execute', has_function_privilege('service_role', oid, 'EXECUTE')
  ) order by proname)
   from pg_proc where pronamespace = 'smarthire_private'::regnamespace
  ) as function_security,
  (select jsonb_agg(pg_get_triggerdef(oid))
   from pg_trigger where tgrelid = 'auth.users'::regclass
     and tgname = 'smarthire_create_profile' and tgenabled = 'O'
  ) as registration_trigger;
