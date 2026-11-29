begin;

-- Use Auth's current confirmation state for both email/password and OAuth users.
create function smarthire_private.has_verified_email()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users
    where id = (select auth.uid())
      and email_confirmed_at is not null
      and nullif(btrim(email), '') is not null
      and is_anonymous is false
  );
$$;

revoke all on function smarthire_private.has_verified_email()
  from public, anon, authenticated, service_role;
grant execute on function smarthire_private.has_verified_email() to authenticated;

create or replace function smarthire_private.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select smarthire_private.has_verified_email()) and exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and account_status = 'active'
  );
$$;

create or replace function smarthire_private.is_active_employer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select smarthire_private.has_verified_email()) and exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'employer'
      and account_status = 'active'
  );
$$;

alter policy profiles_update on public.profiles
  using (
    (id = (select auth.uid()) and account_status = 'active' and (select smarthire_private.has_verified_email()))
    or (select smarthire_private.is_active_admin())
  )
  with check (
    (id = (select auth.uid()) and account_status = 'active' and (select smarthire_private.has_verified_email()))
    or (select smarthire_private.is_active_admin())
  );

commit;
