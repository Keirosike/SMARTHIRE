begin;

-- Stop before changing the schema if existing memberships need reconciliation.
do $$
begin
  if exists (select 1 from public.company_members group by profile_id having count(*) > 1) then
    raise exception 'Resolve existing multi-company memberships before enabling Employer MVP';
  end if;
end;
$$;

create unique index company_members_one_company_per_employer on public.company_members(profile_id);

alter table public.companies
  add column industry text check (char_length(industry) between 1 and 120),
  add column description text check (char_length(description) between 1 and 2000),
  add column location text check (char_length(location) between 1 and 160),
  add column website text check (char_length(website) <= 500 and website ~ '^https?://[^[:space:]]+$'),
  add column contact_email text check (char_length(contact_email) <= 254 and contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  add column contact_phone text check (char_length(contact_phone) between 1 and 40),
  add column owner_profile_id uuid,
  add constraint companies_owner_membership_fk foreign key (id, owner_profile_id)
    references public.company_members(company_id, profile_id) deferrable initially deferred;

-- Existing companies keep their memberships. An unassigned legacy company cannot be claimed through the app.
grant update (industry, description, location, website, contact_email, contact_phone)
  on public.companies to authenticated;

create function smarthire_private.is_admin_with_mfa()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal' = 'aal2', false)
    and (select smarthire_private.is_active_admin());
$$;

revoke all on function smarthire_private.is_admin_with_mfa() from public, anon, authenticated, service_role;
grant execute on function smarthire_private.is_admin_with_mfa() to authenticated;

create table public.employer_requests (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  company_name text not null check (company_name = btrim(company_name) and char_length(company_name) between 1 and 200),
  acknowledgement boolean not null check (acknowledgement),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  check ((status = 'pending') = (reviewed_at is null)),
  check (status <> 'pending' or reviewed_by is null)
);

create unique index employer_requests_one_pending on public.employer_requests(applicant_id) where status = 'pending';
create index employer_requests_applicant_history on public.employer_requests(applicant_id, created_at desc);
create index employer_requests_pending_queue on public.employer_requests(created_at) where status = 'pending';

alter table public.employer_requests enable row level security;
revoke all on public.employer_requests from public, anon, authenticated, service_role;
grant select on public.employer_requests to authenticated;
grant insert (company_name, acknowledgement) on public.employer_requests to authenticated;

create policy employer_requests_select on public.employer_requests for select to authenticated
  using (
    (applicant_id = (select auth.uid()) and (select smarthire_private.has_verified_email())
      and exists (select 1 from public.profiles where id = applicant_id and account_status = 'active'))
    or (select smarthire_private.is_admin_with_mfa())
  );
create policy employer_requests_submit on public.employer_requests for insert to authenticated
  with check (applicant_id = (select auth.uid()) and status = 'pending'
    and (select smarthire_private.is_active_applicant()));

-- The verified Admin approval function handles Employer promotions. Direct platform-role changes still require MFA.
create function smarthire_private.guard_direct_role_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and new.role is distinct from old.role
    and (new.role = 'employer' or not smarthire_private.is_admin_with_mfa()) then
    raise exception 'This role change requires an authorized review' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function smarthire_private.guard_direct_role_change() from public, anon, authenticated, service_role;
create trigger guard_direct_role_change before update of role on public.profiles
  for each row execute function smarthire_private.guard_direct_role_change();

create function public.review_employer_request(p_request_id uuid, p_decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  requester_id uuid;
begin
  if not smarthire_private.is_admin_with_mfa() then
    raise exception 'An active Admin session with MFA is required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved', 'declined') then
    raise exception 'Invalid review decision' using errcode = '22023';
  end if;

  select applicant_id into requester_id from public.employer_requests
  where id = p_request_id and status = 'pending' for update;
  if not found or requester_id = auth.uid() then
    raise exception 'Request cannot be reviewed' using errcode = '22023';
  end if;

  if p_decision = 'approved' then
    update public.profiles as p set role = 'employer'
    where p.id = requester_id and p.role = 'applicant' and p.account_status = 'active'
      and exists (select 1 from auth.users as u where u.id = p.id and u.is_anonymous is false
        and u.email_confirmed_at is not null and nullif(btrim(u.email), '') is not null);
    if not found then
      raise exception 'Requester is no longer eligible for approval' using errcode = '22023';
    end if;
  end if;

  update public.employer_requests
  set status = p_decision, reviewed_at = now(), reviewed_by = (select auth.uid())
  where id = p_request_id;
end;
$$;
revoke all on function public.review_employer_request(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.review_employer_request(uuid, text) to authenticated;

-- Resolve the company from the caller's membership and serialize first-time creation.
create function public.save_my_company(
  p_name text, p_industry text, p_description text, p_location text,
  p_website text, p_contact_email text, p_contact_phone text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  target_company uuid;
begin
  if not smarthire_private.is_active_employer() then
    raise exception 'An active verified Employer is required' using errcode = '42501';
  end if;
  perform 1 from public.profiles where id = caller_id for update;
  if not smarthire_private.is_active_employer() then
    raise exception 'An active verified Employer is required' using errcode = '42501';
  end if;

  select company_id into target_company from public.company_members where profile_id = caller_id;
  if target_company is null then
    target_company := gen_random_uuid();
    insert into public.companies (id, name, slug, owner_profile_id, industry, description, location, website, contact_email, contact_phone)
    values (target_company, p_name, 'company-' || target_company::text, caller_id,
      p_industry, p_description, p_location, p_website, p_contact_email, p_contact_phone);
    insert into public.company_members (company_id, profile_id) values (target_company, caller_id);
  else
    update public.companies
    set name = p_name, industry = p_industry, description = p_description, location = p_location,
      website = p_website, contact_email = p_contact_email, contact_phone = p_contact_phone
    where id = target_company and owner_profile_id = caller_id;
    if not found then
      raise exception 'Only the company owner can edit this profile' using errcode = '42501';
    end if;
  end if;
  return target_company;
end;
$$;
revoke all on function public.save_my_company(text, text, text, text, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.save_my_company(text, text, text, text, text, text, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-logos', 'company-logos', false, 2097152, array['image/webp']);

create policy company_logo_read on storage.objects for select to authenticated
  using (bucket_id = 'company-logos');
-- Scope reads even if another permissive Storage policy is added later.
create policy company_logo_read_guard on storage.objects as restrictive for select to authenticated
  using (
    bucket_id <> 'company-logos'
    or (
      storage.allow_any_operation(array['object.list', 'object.get_authenticated'])
      and (select smarthire_private.is_active_employer())
      and exists (
        select 1 from public.company_members
        where profile_id = (select auth.uid()) and name = company_id::text || '/logo.webp'
      )
    )
  );
create policy company_logo_anon_read_guard on storage.objects as restrictive for select to anon
  using (bucket_id <> 'company-logos');
create policy company_logo_insert_guard on storage.objects as restrictive for insert to anon, authenticated
  with check (bucket_id <> 'company-logos');
create policy company_logo_update_guard on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id <> 'company-logos') with check (bucket_id <> 'company-logos');
create policy company_logo_delete_guard on storage.objects as restrictive for delete to anon, authenticated
  using (bucket_id <> 'company-logos');

commit;
