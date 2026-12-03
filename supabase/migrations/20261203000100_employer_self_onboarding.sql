begin;

create function public.enroll_employer()
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles p set role = 'employer'
    where p.id = auth.uid() and p.role = 'applicant' and p.account_status = 'active'
      and smarthire_private.is_active_applicant();
  if not found and not smarthire_private.is_active_employer() then
    raise exception 'An active verified account is required' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.enroll_employer() from public, anon, authenticated, service_role;
grant execute on function public.enroll_employer() to authenticated;
revoke insert (company_name, acknowledgement) on public.employer_requests from authenticated;
revoke execute on function public.review_employer_request(uuid,text) from authenticated;

alter table public.jobs alter column published_at drop not null, alter column published_at drop default;
drop index public.open_jobs_recent;
create index open_jobs_recent on public.jobs (published_at desc) where published_at is not null and closed_at is null;

create function smarthire_private.company_accepts_applications(target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.companies c
    join public.company_members m on m.company_id = c.id and m.profile_id = c.owner_profile_id
    join public.profiles p on p.id = m.profile_id
    join auth.users u on u.id = p.id
    where c.id = target and p.role = 'employer' and p.account_status = 'active'
      and u.email_confirmed_at is not null and u.is_anonymous is false and nullif(btrim(u.email), '') is not null
      and smarthire_private.company_profile_complete(c.id)
  );
$$;
revoke all on function smarthire_private.company_accepts_applications(uuid) from public, anon, authenticated, service_role;
grant execute on function smarthire_private.company_accepts_applications(uuid) to anon, authenticated;

create or replace function smarthire_private.can_publish_company_jobs(target uuid)
returns boolean language sql stable set search_path = '' as $$
  select smarthire_private.is_company_owner(target)
    and smarthire_private.company_accepts_applications(target);
$$;

-- Retire submission and review writes while preserving historical private evidence.
revoke execute on function public.submit_company_verification(uuid,uuid,text,text,boolean),
  public.review_company_verification(uuid,text,text) from authenticated;

create function public.company_can_publish(target uuid)
returns boolean language sql stable set search_path = '' as $$
  select smarthire_private.can_publish_company_jobs(target);
$$;
revoke all on function public.company_can_publish(uuid) from public, anon, authenticated, service_role;
grant execute on function public.company_can_publish(uuid) to authenticated;

alter policy open_jobs_read on public.jobs using (
  published_at is not null and closed_at is null and smarthire_private.company_accepts_applications(company_id)
);
alter policy company_applications_read on public.job_applications using (
  exists (select 1 from public.jobs j where j.id = job_id and smarthire_private.can_publish_company_jobs(j.company_id))
);
alter policy company_applications_update on public.job_applications using (
  exists (select 1 from public.jobs j where j.id = job_id and smarthire_private.can_publish_company_jobs(j.company_id))
) with check (
  exists (select 1 from public.jobs j where j.id = job_id and smarthire_private.can_publish_company_jobs(j.company_id))
);

create function public.save_job_draft(target uuid, draft uuid, job_title text, job_location text, job_description text, skills text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
  company_label text;
  cleaned text[];
begin
  if not smarthire_private.is_company_owner(target) then
    raise exception 'Company ownership is required' using errcode = '42501';
  end if;
  if not smarthire_private.can_publish_company_jobs(target) then
    raise exception 'Complete your company profile first' using errcode = '42501';
  end if;
  if skills is null or cardinality(skills) not between 1 and 12 or exists (
    select 1 from unnest(skills) s where s is null or char_length(btrim(s)) not between 1 and 80
  ) then
    raise exception 'Invalid required skills' using errcode = '22023';
  end if;
  select array_agg(skill order by skill) into cleaned from (
    select distinct lower(btrim(s)) as skill from unnest(skills) s
  ) normalized;
  select name into company_label from public.companies where id = target;
  if draft is null then
    insert into public.jobs(company_id, company_name, title, location, description, required_skills)
      values(target, company_label, btrim(job_title), btrim(job_location), btrim(job_description), cleaned)
      returning id into saved;
  else
    update public.jobs set title = btrim(job_title), location = btrim(job_location),
      description = btrim(job_description), required_skills = cleaned
      where id = draft and company_id = target and published_at is null and closed_at is null returning id into saved;
  end if;
  if saved is null then
    raise exception 'Draft unavailable' using errcode = '42501';
  end if;
  return saved;
end;
$$;

create function public.publish_job_draft(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  company uuid;
  company_label text;
begin
  select company_id into company from public.jobs where id = target;
  if not smarthire_private.is_company_owner(company) then
    raise exception 'Company ownership is required' using errcode = '42501';
  end if;
  select name into company_label from public.companies where id = company for update;
  if not smarthire_private.can_publish_company_jobs(company) then
    raise exception 'Complete your company profile first' using errcode = '42501';
  end if;
  update public.jobs set company_name = company_label, published_at = clock_timestamp()
    where id = target and published_at is null and closed_at is null;
  if not found then
    raise exception 'Draft unavailable' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.save_job_draft(uuid,uuid,text,text,text,text[]), public.publish_job_draft(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.save_job_draft(uuid,uuid,text,text,text,text[]), public.publish_job_draft(uuid) to authenticated;

create or replace function public.publish_job(target uuid, job_title text, job_location text, job_description text, skills text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  job_id uuid;
  company_label text;
  cleaned text[];
begin
  if not smarthire_private.is_company_owner(target) then
    raise exception 'Company ownership is required' using errcode = '42501';
  end if;
  select name into company_label from public.companies where id = target for update;
  if not smarthire_private.can_publish_company_jobs(target) then
    raise exception 'Complete your company profile first' using errcode = '42501';
  end if;
  if skills is null or cardinality(skills) > 12 or exists (
    select 1 from unnest(skills) s where s is null or char_length(btrim(s)) not between 1 and 80
  ) then
    raise exception 'Invalid required skills' using errcode = '22023';
  end if;
  select array_agg(skill order by skill) into cleaned from (select distinct lower(btrim(s)) as skill from unnest(skills) s) normalized;
  insert into public.jobs (company_id, company_name, title, location, description, required_skills, published_at)
    values (target, company_label, btrim(job_title), btrim(job_location), btrim(job_description), cleaned, clock_timestamp()) returning id into job_id;
  return job_id;
end;
$$;

create or replace function public.close_job(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.jobs set closed_at = now()
  where id = target and published_at is not null and closed_at is null and smarthire_private.is_company_owner(company_id);
  if not found then
    raise exception 'Open company job required' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.apply_for_job(target uuid, share_contact boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  applicant uuid := auth.uid();
  requirements text[];
  candidate_name text;
  email text;
  matches text[];
  listing_title text;
  company_label text;
  company uuid;
begin
  if share_contact is distinct from true or not smarthire_private.is_active_applicant() then
    raise exception 'An active Applicant and consent are required' using errcode = '42501';
  end if;
  select company_id into company from public.jobs where id = target;
  perform 1 from public.companies where id = company for update;
  select required_skills, title, company_name into requirements, listing_title, company_label from public.jobs
    where id = target and published_at is not null and closed_at is null
      and smarthire_private.company_accepts_applications(company_id) for update;
  if not found then
    raise exception 'This job is closed or unavailable' using errcode = '22023';
  end if;
  select p.display_name, u.email into candidate_name, email from public.profiles p
    join auth.users u on u.id = p.id where p.id = applicant;
  if nullif(btrim(candidate_name), '') is null or email is null then
    raise exception 'Add a display name before applying' using errcode = '22023';
  end if;
  select array(select wanted from unnest(requirements) wanted where exists (
    select 1 from public.applicant_skills s where s.applicant_id = applicant and lower(btrim(s.name)) = wanted
  )) into matches;
  insert into public.job_applications (job_id, applicant_id, job_title, company_name, applicant_name, contact_email, matched_skills, required_skill_count)
    values (target, applicant, listing_title, company_label, candidate_name, email, matches, cardinality(requirements));
end;
$$;

-- Account status changes are limited to this MFA-protected operation.
revoke update (account_status) on public.profiles from authenticated;
alter policy profiles_read on public.profiles using (
  id = (select auth.uid()) or (select smarthire_private.is_admin_with_mfa())
);
alter policy profiles_update on public.profiles
  using ((id = (select auth.uid()) and account_status = 'active' and (select smarthire_private.has_verified_email()))
    or (select smarthire_private.is_admin_with_mfa()))
  with check ((id = (select auth.uid()) and account_status = 'active' and (select smarthire_private.has_verified_email()))
    or (select smarthire_private.is_admin_with_mfa()));
alter policy companies_read on public.companies using (
  (select smarthire_private.is_admin_with_mfa()) or exists (
    select 1 from public.company_members m where m.company_id = companies.id and m.profile_id = (select auth.uid())
  )
);
alter policy companies_insert on public.companies with check ((select smarthire_private.is_admin_with_mfa()));
alter policy companies_update on public.companies
  using ((select smarthire_private.is_admin_with_mfa())) with check ((select smarthire_private.is_admin_with_mfa()));
alter policy company_members_read on public.company_members using (
  (select smarthire_private.is_admin_with_mfa())
  or (profile_id = (select auth.uid()) and (select smarthire_private.is_active_employer()))
);
alter policy company_members_insert on public.company_members with check ((select smarthire_private.is_admin_with_mfa()));
alter policy company_members_delete on public.company_members using ((select smarthire_private.is_admin_with_mfa()));

create function public.admin_set_account_status(target uuid, new_status public.account_status)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not smarthire_private.is_admin_with_mfa() then
    raise exception 'An active Admin with MFA is required' using errcode = '42501';
  end if;
  update public.profiles set account_status = new_status
    where id = target and id <> auth.uid() and role in ('employer','applicant') and new_status is not null;
  if not found then raise exception 'Account unavailable' using errcode = '22023'; end if;
end;
$$;

create function public.admin_recruitment_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not smarthire_private.is_admin_with_mfa() then
    raise exception 'An active Admin with MFA is required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'accounts', coalesce((select jsonb_agg(to_jsonb(a)) from (
      select id, display_name, role, account_status from public.profiles
      where role in ('employer','applicant') order by created_at desc, id limit 50
    ) a), '[]'::jsonb),
    'companies', coalesce((select jsonb_agg(to_jsonb(c)) from (
      select id, name, smarthire_private.company_profile_complete(id) as complete
      from public.companies order by created_at desc, id limit 50
    ) c), '[]'::jsonb),
    'jobs', coalesce((select jsonb_agg(to_jsonb(j)) from (
      select id, title, company_name, case when closed_at is not null then 'closed'
        when published_at is null then 'draft'
        when not smarthire_private.company_accepts_applications(company_id) then 'paused'
        else 'published' end as status
      from public.jobs order by published_at desc nulls last, id limit 50
    ) j), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_set_account_status(uuid,public.account_status), public.admin_recruitment_overview()
  from public, anon, authenticated, service_role;
grant execute on function public.admin_set_account_status(uuid,public.account_status), public.admin_recruitment_overview()
  to authenticated;

commit;
