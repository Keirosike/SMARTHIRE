begin;

alter table public.companies
  add column identity_version bigint not null default 1,
  add column company_size text check (company_size in ('1–10','11–50','51–200','201–500','501–1000','1001+')),
  add column company_type text check (company_type in ('Sole proprietorship','Partnership','Corporation')),
  add column year_established smallint check (year_established >= 1800 and year_established <= extract(year from current_date)),
  add column business_address text check (char_length(btrim(business_address)) between 1 and 300),
  add column city text check (char_length(btrim(city)) between 1 and 120),
  add column province text check (char_length(btrim(province)) between 1 and 120),
  add column social_url text check (char_length(social_url) <= 500 and social_url ~ '^https?://[^[:space:]]+$');

create function smarthire_private.bump_company_identity_version()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.name is distinct from old.name or new.company_type is distinct from old.company_type then
    new.identity_version := old.identity_version + 1;
  end if;
  return new;
end;
$$;
create trigger company_identity_changed before update of name, company_type on public.companies
  for each row execute function smarthire_private.bump_company_identity_version();
revoke all on function smarthire_private.bump_company_identity_version() from public, anon, authenticated, service_role;

create table public.company_representatives (
  company_id uuid primary key references public.companies(id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 160),
  designation text not null check (char_length(btrim(designation)) between 1 and 120),
  business_email text not null check (char_length(business_email) <= 254 and business_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  contact_number text not null check (char_length(btrim(contact_number)) between 1 and 40)
);

create table public.company_verifications (
  id uuid primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  company_name text not null,
  company_type text not null,
  identity_version bigint not null,
  registration_type text not null check (registration_type in ('DTI','SEC')),
  registration_number text not null check (char_length(btrim(registration_number)) between 1 and 80),
  has_permit boolean not null default false,
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  rejection_reason text check (char_length(btrim(rejection_reason)) between 1 and 1000),
  submitted_by uuid references public.profiles(id) on delete set null,
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  check ((status = 'rejected') = (rejection_reason is not null)),
  check ((status = 'pending') = (reviewed_at is null)),
  check ((registration_type = 'DTI') = (company_type = 'Sole proprietorship'))
);
create unique index company_verifications_one_pending on public.company_verifications(company_id) where status = 'pending';
create index company_verifications_history on public.company_verifications(company_id, submitted_at desc, id desc);
create index company_verifications_queue on public.company_verifications(submitted_at) where status = 'pending';

create function smarthire_private.is_company_owner(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select smarthire_private.is_active_employer()) and exists (
    select 1 from public.companies c join public.company_members m on m.company_id = c.id
    where c.id = target and c.owner_profile_id = (select auth.uid()) and m.profile_id = c.owner_profile_id
  );
$$;

alter table public.company_representatives enable row level security;
alter table public.company_verifications enable row level security;
revoke all on public.company_representatives, public.company_verifications from public, anon, authenticated, service_role;
grant select on public.company_representatives, public.company_verifications to authenticated;
create policy representatives_read on public.company_representatives for select to authenticated
  using (smarthire_private.is_company_owner(company_id) or (select smarthire_private.is_admin_with_mfa()));
create policy verifications_read on public.company_verifications for select to authenticated
  using (smarthire_private.is_company_owner(company_id) or (select smarthire_private.is_admin_with_mfa()));

create function public.save_company_onboarding_step(step text, fields jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  target uuid;
begin
  if not smarthire_private.is_active_employer() then
    raise exception 'An active verified Employer is required' using errcode = '42501';
  end if;
  perform 1 from public.profiles where id = (select auth.uid()) for update;
  if not smarthire_private.is_active_employer() then
    raise exception 'An active verified Employer is required' using errcode = '42501';
  end if;
  select company_id into target from public.company_members where profile_id = (select auth.uid());
  if target is null and step = 'information' then
    target := public.save_my_company(btrim(fields->>'name'), null, null, null, null, null, null);
  end if;
  if not smarthire_private.is_company_owner(target) then
    raise exception 'Company ownership is required' using errcode = '42501';
  end if;
  perform 1 from public.companies where id = target for update;

  case step
    when 'information' then
      update public.companies set name = btrim(fields->>'name'),
        industry = nullif(btrim(fields->>'industry'), ''), description = nullif(btrim(fields->>'description'), ''),
        company_size = nullif(fields->>'company_size', ''), company_type = nullif(fields->>'company_type', ''),
        year_established = nullif(fields->>'year_established', '')::smallint
      where id = target;
    when 'contact' then
      update public.companies set business_address = nullif(btrim(fields->>'business_address'), ''),
        city = nullif(btrim(fields->>'city'), ''), province = nullif(btrim(fields->>'province'), ''),
        contact_email = nullif(btrim(fields->>'contact_email'), ''), contact_phone = nullif(btrim(fields->>'contact_phone'), ''),
        website = nullif(btrim(fields->>'website'), ''), social_url = nullif(btrim(fields->>'social_url'), '')
      where id = target;
    when 'representative' then
      insert into public.company_representatives (company_id, full_name, designation, business_email, contact_number)
      values (target, btrim(fields->>'full_name'), btrim(fields->>'designation'), btrim(fields->>'business_email'), btrim(fields->>'contact_number'))
      on conflict (company_id) do update set full_name = excluded.full_name, designation = excluded.designation,
        business_email = excluded.business_email, contact_number = excluded.contact_number;
    else
      raise exception 'Invalid onboarding step' using errcode = '22023';
  end case;
  return target;
end;
$$;

create function smarthire_private.company_profile_complete(target uuid)
returns boolean
language sql stable set search_path = ''
as $$
  select exists (
    select 1 from public.companies c join public.company_representatives r on r.company_id = c.id
    where c.id = target and c.company_size is not null and c.company_type is not null
      and nullif(btrim(c.industry),'') is not null and nullif(btrim(c.description),'') is not null
      and c.business_address is not null and c.city is not null and c.province is not null
      and c.contact_email is not null and nullif(btrim(c.contact_phone),'') is not null
  );
$$;

create function smarthire_private.can_publish_company_jobs(target uuid)
returns boolean
language sql stable set search_path = ''
as $$
  select smarthire_private.is_company_owner(target)
    and smarthire_private.company_profile_complete(target)
    and exists (
      select 1 from public.companies c join lateral (
        select status, identity_version from public.company_verifications
        where company_id = target order by submitted_at desc, id desc limit 1
      ) v on true
      where c.id = target and v.status = 'verified' and v.identity_version = c.identity_version
    );
$$;

create function public.submit_company_verification(target uuid, submission uuid, registration text, registration_id text, permit boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  company public.companies%rowtype;
  prefix text := target::text || '/' || submission::text || '/';
begin
  if not smarthire_private.is_company_owner(target) then
    raise exception 'Company ownership is required' using errcode = '42501';
  end if;
  select * into company from public.companies where id = target for update;
  if not smarthire_private.is_company_owner(target) or not smarthire_private.company_profile_complete(target) then
    raise exception 'Complete the company profile first' using errcode = '42501';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'company-verification-documents' and name = prefix || 'registration.pdf')
    or (permit and not exists (select 1 from storage.objects where bucket_id = 'company-verification-documents' and name = prefix || 'permit.pdf')) then
    raise exception 'Verification evidence is missing' using errcode = '22023';
  end if;
  insert into public.company_verifications (id, company_id, company_name, company_type, identity_version, registration_type, registration_number, has_permit, submitted_by)
    values (submission, target, company.name, company.company_type, company.identity_version, registration, btrim(registration_id), permit, (select auth.uid()));
end;
$$;

create function public.review_company_verification(submission uuid, decision text, reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not smarthire_private.is_admin_with_mfa() then
    raise exception 'An active Admin with MFA is required' using errcode = '42501';
  end if;
  if decision is null or decision not in ('verified','rejected') then
    raise exception 'Invalid verification decision' using errcode = '22023';
  end if;
  perform 1 from public.companies c join public.company_verifications v on v.company_id = c.id
    where v.id = submission for update of c;
  update public.company_verifications v set status = decision,
    rejection_reason = case when decision = 'rejected' then nullif(btrim(reason), '') end,
    reviewed_by = (select auth.uid()), reviewed_at = now()
  where v.id = submission and v.status = 'pending' and v.submitted_by is distinct from (select auth.uid())
    and not exists (select 1 from public.companies c where c.id = v.company_id and c.owner_profile_id = (select auth.uid()))
    and (decision = 'rejected' or exists (select 1 from public.companies c where c.id = v.company_id
      and c.identity_version = v.identity_version));
  if not found then
    raise exception 'Submission is no longer eligible for this decision' using errcode = '22023';
  end if;
end;
$$;

revoke all on function smarthire_private.is_company_owner(uuid), smarthire_private.company_profile_complete(uuid),
  smarthire_private.can_publish_company_jobs(uuid), public.save_company_onboarding_step(text,jsonb),
  public.submit_company_verification(uuid,uuid,text,text,boolean), public.review_company_verification(uuid,text,text)
  from public, anon, authenticated, service_role;
grant execute on function smarthire_private.is_company_owner(uuid), smarthire_private.company_profile_complete(uuid),
  smarthire_private.can_publish_company_jobs(uuid), public.save_company_onboarding_step(text,jsonb),
  public.submit_company_verification(uuid,uuid,text,text,boolean), public.review_company_verification(uuid,text,text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-verification-documents','company-verification-documents',false,5242880,array['application/pdf']);

create policy verification_documents_read on storage.objects for select to authenticated
  using (bucket_id = 'company-verification-documents');
create policy verification_documents_read_guard on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'company-verification-documents' or (
    storage.allow_any_operation(array['object.list','object.get_authenticated']) and exists (
      select 1 from public.company_verifications v where
        name = v.company_id::text || '/' || v.id::text || '/registration.pdf'
        or (v.has_permit and name = v.company_id::text || '/' || v.id::text || '/permit.pdf')
    )
  ));
create policy verification_documents_anon_guard on storage.objects as restrictive for select to anon
  using (bucket_id <> 'company-verification-documents');
create policy verification_documents_insert_guard on storage.objects as restrictive for insert to anon, authenticated
  with check (bucket_id <> 'company-verification-documents');
create policy verification_documents_update_guard on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id <> 'company-verification-documents') with check (bucket_id <> 'company-verification-documents');
create policy verification_documents_delete_guard on storage.objects as restrictive for delete to anon, authenticated
  using (bucket_id <> 'company-verification-documents');

commit;
