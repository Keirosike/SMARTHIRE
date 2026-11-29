begin;

create schema smarthire_private;
revoke all on schema smarthire_private from public, anon, authenticated, service_role;
grant usage on schema smarthire_private to authenticated;

create type public.profile_role as enum ('applicant', 'employer', 'admin');
create type public.account_status as enum ('active', 'suspended');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name = btrim(display_name) and char_length(display_name) between 1 and 120),
  role public.profile_role not null default 'applicant',
  account_status public.account_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, role)
);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 200),
  slug text not null unique check (char_length(slug) <= 100 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.company_members (
  company_id uuid not null references public.companies (id) on delete cascade,
  profile_id uuid not null,
  -- The composite FK prevents membership from surviving a change away from employer.
  profile_role public.profile_role generated always as ('employer'::public.profile_role) stored not null,
  created_at timestamptz not null default now(),
  primary key (company_id, profile_id),
  foreign key (profile_id, profile_role) references public.profiles (id, role) on delete cascade
);

create index company_members_profile_id_idx on public.company_members (profile_id);

alter table public.profiles enable row level security;
alter table public.companies enable row level security;
alter table public.company_members enable row level security;

revoke all on table public.profiles, public.companies, public.company_members
  from public, anon, authenticated, service_role;
grant usage on schema public to authenticated;
grant select on table public.profiles, public.companies, public.company_members to authenticated;
grant update (display_name, role, account_status) on public.profiles to authenticated;
grant insert (name, slug), update (name, slug) on public.companies to authenticated;
grant insert (company_id, profile_id), delete on public.company_members to authenticated;

-- Run this migration as postgres, the table and function owner.
create function smarthire_private.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and account_status = 'active'
  );
$$;

create function smarthire_private.is_active_employer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'employer'
      and account_status = 'active'
  );
$$;

revoke all on function smarthire_private.is_active_admin(), smarthire_private.is_active_employer()
  from public, anon, authenticated, service_role;
grant execute on function smarthire_private.is_active_admin(), smarthire_private.is_active_employer()
  to authenticated;

create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select smarthire_private.is_active_admin()));

create policy profiles_update on public.profiles for update to authenticated
  using (
    (id = (select auth.uid()) and account_status = 'active')
    or (select smarthire_private.is_active_admin())
  )
  with check (
    (id = (select auth.uid()) and account_status = 'active')
    or (select smarthire_private.is_active_admin())
  );

create policy companies_read on public.companies for select to authenticated
  using (
    (select smarthire_private.is_active_admin())
    or exists (
      select 1
      from public.company_members
      where company_id = companies.id and profile_id = (select auth.uid())
    )
  );

create policy companies_insert on public.companies for insert to authenticated
  with check ((select smarthire_private.is_active_admin()));

create policy companies_update on public.companies for update to authenticated
  using ((select smarthire_private.is_active_admin()))
  with check ((select smarthire_private.is_active_admin()));

create policy company_members_read on public.company_members for select to authenticated
  using (
    (select smarthire_private.is_active_admin())
    or (profile_id = (select auth.uid()) and (select smarthire_private.is_active_employer()))
  );

create policy company_members_insert on public.company_members for insert to authenticated
  with check ((select smarthire_private.is_active_admin()));

create policy company_members_delete on public.company_members for delete to authenticated
  using ((select smarthire_private.is_active_admin()));

create function smarthire_private.guard_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' then
    if old.id = (select auth.uid()) then
      if new.role is distinct from old.role
        or new.account_status is distinct from old.account_status then
        raise exception 'You cannot change your own role or account status' using errcode = '42501';
      end if;
    elsif new.display_name is distinct from old.display_name then
      raise exception 'Only the profile owner can change the display name' using errcode = '42501';
    elsif not smarthire_private.is_active_admin() then
      raise exception 'An active administrator is required' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create function smarthire_private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create function smarthire_private.create_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function smarthire_private.guard_profile_update(),
  smarthire_private.touch_updated_at(), smarthire_private.create_profile_for_auth_user()
  from public, anon, authenticated, service_role;

create trigger guard_profile_update before update on public.profiles
  for each row execute function smarthire_private.guard_profile_update();

create trigger touch_profile_updated_at before update on public.profiles
  for each row execute function smarthire_private.touch_updated_at();

create trigger touch_company_updated_at before update on public.companies
  for each row execute function smarthire_private.touch_updated_at();

create trigger smarthire_create_profile after insert on auth.users
  for each row execute function smarthire_private.create_profile_for_auth_user();

insert into public.profiles (id)
select id from auth.users
on conflict (id) do nothing;

commit;
