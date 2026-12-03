begin;

alter table public.jobs
  add column responsibilities text check (char_length(responsibilities) between 1 and 4000),
  add column required_qualifications text check (char_length(required_qualifications) between 1 and 4000),
  add column preferred_qualifications text check (char_length(preferred_qualifications) between 1 and 4000),
  add column education_requirements text check (char_length(education_requirements) between 1 and 1000),
  add column experience_requirements text check (char_length(experience_requirements) between 1 and 1000),
  add column application_deadline date;

alter table public.job_applications
  add column shared_qualifications jsonb,
  add column matched_skill_count integer generated always as (cardinality(matched_skills)) stored;

create index job_applications_rank_idx on public.job_applications(job_id, matched_skill_count desc, submitted_at, applicant_id);

alter policy open_jobs_read on public.jobs using (
  published_at is not null and closed_at is null
  and (application_deadline is null or application_deadline >= (now() at time zone 'Asia/Manila')::date)
  and smarthire_private.company_accepts_applications(company_id)
);

create function smarthire_private.enforce_job_deadline()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  deadline date;
begin
  if tg_table_name = 'jobs' then
    if old.published_at is not null or new.published_at is null then
      return new;
    end if;
    deadline := new.application_deadline;
  else
    select application_deadline into deadline from public.jobs where id = new.job_id;
  end if;
  if deadline < (clock_timestamp() at time zone 'Asia/Manila')::date then
    raise exception 'The application deadline has passed' using errcode = '22023';
  end if;
  return new;
end;
$$;

revoke all on function smarthire_private.enforce_job_deadline() from public, anon, authenticated, service_role;
create trigger enforce_publish_deadline before update of published_at on public.jobs
  for each row execute function smarthire_private.enforce_job_deadline();
create trigger enforce_application_deadline before insert on public.job_applications
  for each row execute function smarthire_private.enforce_job_deadline();

create function public.save_recruitment_draft(target uuid, draft uuid, fields jsonb, skills text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
begin
  saved := public.save_job_draft_details(target, draft, fields->>'title', fields->>'location', fields->>'description',
    skills, fields->>'employment_type', fields->>'work_arrangement', fields->>'salary_label',
    (fields->>'show_company_logo') = 'Show on this listing');
  update public.jobs set
    responsibilities = nullif(btrim(fields->>'responsibilities'), ''),
    required_qualifications = nullif(btrim(fields->>'required_qualifications'), ''),
    preferred_qualifications = nullif(btrim(fields->>'preferred_qualifications'), ''),
    education_requirements = nullif(btrim(fields->>'education_requirements'), ''),
    experience_requirements = nullif(btrim(fields->>'experience_requirements'), ''),
    application_deadline = nullif(fields->>'application_deadline', '')::date
  where id = saved and company_id = target and published_at is null;
  return saved;
end;
$$;

-- Sharing is scoped to one application. Existing applications retain their original privacy.
create function public.submit_recruitment_application(target uuid, employer uuid, share_resume boolean, share_qualifications boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  applicant uuid := auth.uid();
begin
  perform public.apply_with_profile_resume(target, employer, share_resume);
  if share_qualifications is not true then return; end if;
  update public.job_applications set shared_qualifications = jsonb_build_object(
    'headline', (select headline from public.applicant_details where applicant_id = applicant),
    'skills', coalesce((select jsonb_agg(s.name order by s.name) from (
      select name from public.applicant_skills where applicant_id = applicant order by name limit 100
    ) s), '[]'::jsonb),
    'education', coalesce((select jsonb_agg(to_jsonb(e)) from (
      select credential, field_of_study, institution from public.applicant_education
      where applicant_id = applicant order by start_date desc, id limit 20
    ) e), '[]'::jsonb),
    'experience', coalesce((select jsonb_agg(to_jsonb(e)) from (
      select experience.job_title, experience.employer, experience.start_date, experience.end_date
      from public.applicant_experience experience
      where experience.applicant_id = applicant order by experience.start_date desc, experience.id limit 20
    ) e), '[]'::jsonb)
  ) where job_id = target and applicant_id = applicant;
end;
$$;

create function public.admin_workspace(section text, search text, filter text, page_number integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  q text := lower(left(coalesce(search, ''), 100));
  skip integer := (greatest(1, least(9999, coalesce(page_number, 1))) - 1) * 15;
  today date := (now() at time zone 'Asia/Manila')::date;
  result jsonb;
begin
  if not smarthire_private.is_admin_with_mfa() then
    raise exception 'An active Admin with MFA is required' using errcode = '42501';
  end if;

  if section = 'dashboard' then
    return jsonb_build_object(
      'users', (select count(*) from public.profiles),
      'applicants', (select count(*) from public.profiles where role = 'applicant'),
      'employers', (select count(*) from public.profiles where role = 'employer'),
      'suspended', (select count(*) from public.profiles where account_status = 'suspended'),
      'companies', (select count(*) from public.companies),
      'active_jobs', (select count(*) from public.jobs where published_at is not null and closed_at is null
        and (application_deadline is null or application_deadline >= today)
        and smarthire_private.company_accepts_applications(company_id)),
      'closed_jobs', (select count(*) from public.jobs where closed_at is not null),
      'applications', (select count(*) from public.job_applications),
      'shortlisted', (select count(*) from public.job_applications where status = 'shortlisted'),
      'submitted', (select count(*) from public.job_applications where status = 'submitted'),
      'declined', (select count(*) from public.job_applications where status = 'declined')
    );
  elsif section in ('users', 'applicants', 'employers') then
    select jsonb_agg(to_jsonb(a)) into result from (
      select p.id, p.display_name, p.role, p.account_status, p.created_at,
        u.email_confirmed_at is not null as email_verified, d.headline, d.location,
        c.name as company_name, c.id as company_id
      from public.profiles p join auth.users u on u.id = p.id
      left join public.applicant_details d on d.applicant_id = p.id and p.role = 'applicant'
      left join public.companies c on c.owner_profile_id = p.id and p.role = 'employer'
      where (section = 'users' or (section = 'applicants' and p.role = 'applicant') or (section = 'employers' and p.role = 'employer'))
        and strpos(lower(concat_ws(' ', p.display_name, c.name, d.headline)), q) > 0
        and (coalesce(filter,'') = '' or p.account_status::text = filter)
      order by p.created_at desc, p.id limit 16 offset skip
    ) a;
  elsif section = 'companies' then
    select jsonb_agg(to_jsonb(c)) into result from (
      select c.id, c.name, c.industry, c.description, c.location, c.website, p.display_name as owner_name,
        p.account_status, smarthire_private.company_profile_complete(c.id) as complete,
        (select count(*) from public.jobs j where j.company_id = c.id) as listings
      from public.companies c left join public.profiles p on p.id = c.owner_profile_id
      where strpos(lower(concat_ws(' ', c.name, p.display_name, c.industry)), q) > 0
        and (coalesce(filter,'') = '' or p.account_status::text = filter)
      order by c.created_at desc, c.id limit 16 offset skip
    ) c;
  elsif section = 'jobs' then
    select jsonb_agg(to_jsonb(j)) into result from (
      select listing.* from (
        select j.id, j.title, j.company_name, j.company_id, j.published_at, j.closed_at,
          case when j.closed_at is not null then 'closed' when j.published_at is null then 'draft'
            when j.application_deadline < today then 'expired'
            when not smarthire_private.company_accepts_applications(j.company_id) then 'paused'
            else 'published' end as status
        from public.jobs j
      ) listing
      where strpos(lower(concat_ws(' ', listing.title, listing.company_name)), q) > 0
        and (coalesce(filter,'') = '' or listing.status = filter)
      order by listing.published_at desc nulls last, listing.id limit 16 offset skip
    ) j;
  elsif section = 'applications' then
    select jsonb_agg(to_jsonb(a)) into result from (
      select job_id, job_title, company_name, status, submitted_at
      from public.job_applications
      where strpos(lower(concat_ws(' ', job_title, company_name)), q) > 0
        and (coalesce(filter,'') = '' or status = filter)
      order by submitted_at desc, job_id, applicant_id limit 16 offset skip
    ) a;
  else
    raise exception 'Invalid workspace section' using errcode = '22023';
  end if;
  return coalesce(result, '[]'::jsonb);
end;
$$;

create function public.admin_close_recruitment_job(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not smarthire_private.is_admin_with_mfa() then
    raise exception 'An active Admin with MFA is required' using errcode = '42501';
  end if;
  update public.jobs set closed_at = clock_timestamp()
    where id = target and published_at is not null and closed_at is null;
  if not found then raise exception 'Open published job required' using errcode = '22023'; end if;
end;
$$;

revoke all on function public.save_recruitment_draft(uuid,uuid,jsonb,text[]),
  public.submit_recruitment_application(uuid,uuid,boolean,boolean), public.admin_workspace(text,text,text,integer),
  public.admin_close_recruitment_job(uuid) from public, anon, authenticated, service_role;
grant execute on function public.save_recruitment_draft(uuid,uuid,jsonb,text[]),
  public.submit_recruitment_application(uuid,uuid,boolean,boolean), public.admin_workspace(text,text,text,integer),
  public.admin_close_recruitment_job(uuid) to authenticated;

commit;
