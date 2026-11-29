-- Compare the live schema with the initial migration before considering a history repair.
with tables as (
  select c.oid, c.relname, pg_get_userbyid(c.relowner) as owner,
    c.relrowsecurity, c.relforcerowsecurity, c.relacl
  from pg_class c
  where c.relnamespace = 'public'::regnamespace
    and c.relname in ('profiles', 'companies', 'company_members')
)
select jsonb_build_object(
  'schema', (select jsonb_build_object(
    'owner', pg_get_userbyid(nspowner), 'acl', nspacl
  ) from pg_namespace where nspname = 'smarthire_private'),
  'tables', (select jsonb_object_agg(relname, jsonb_build_object(
    'owner', owner, 'rls', relrowsecurity, 'force_rls', relforcerowsecurity, 'acl', relacl,
    'columns', (select jsonb_agg(jsonb_build_array(
      a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull, a.attgenerated,
      pg_get_expr(d.adbin, d.adrelid), a.attacl
    ) order by a.attnum) from pg_attribute a left join pg_attrdef d
      on d.adrelid = a.attrelid and d.adnum = a.attnum
      where a.attrelid = tables.oid and a.attnum > 0 and not a.attisdropped),
    'constraints', (select jsonb_object_agg(conname, jsonb_build_array(
      pg_get_constraintdef(oid), convalidated
    -- PostgreSQL 18 also stores NOT NULL constraints here. Compare nullability above.
    )) from pg_constraint where conrelid = tables.oid and contype <> 'n'),
    'indexes', (select jsonb_object_agg(indexrelid::regclass::text, jsonb_build_array(
      pg_get_indexdef(indexrelid), indisvalid
    )) from pg_index where indrelid = tables.oid),
    'policies', (select jsonb_object_agg(polname, jsonb_build_array(
      polcmd, polpermissive, array(select pg_get_userbyid(role_id) from unnest(polroles) role_id),
      pg_get_expr(polqual, polrelid), pg_get_expr(polwithcheck, polrelid)
    )) from pg_policy where polrelid = tables.oid)
  )) from tables),
  'functions', (select jsonb_object_agg(proname, jsonb_build_array(
    pg_get_functiondef(oid), pg_get_userbyid(proowner), proacl
  )) from pg_proc where pronamespace = 'smarthire_private'::regnamespace),
  'triggers', (select jsonb_object_agg(tgrelid::regclass::text || '.' || tgname,
    jsonb_build_array(pg_get_triggerdef(oid), tgenabled))
  from pg_trigger where not tgisinternal and (
    tgrelid in (select oid from tables) or tgrelid = 'auth.users'::regclass
  )),
  'enums', (select jsonb_object_agg(typname, labels) from (
    select typname, jsonb_agg(enumlabel order by enumsortorder) as labels
    from pg_type join pg_enum on enumtypid = pg_type.oid
    where typnamespace = 'public'::regnamespace
      and typname in ('profile_role', 'account_status')
    group by typname
  ) definitions)
) as catalog;
