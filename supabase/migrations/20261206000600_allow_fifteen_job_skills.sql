begin;

alter table public.jobs
  drop constraint jobs_required_skills_check,
  add constraint jobs_required_skills_check check (cardinality(required_skills) between 1 and 15);

create or replace function public.save_job_draft(target uuid, draft uuid, job_title text, job_location text, job_description text, skills text[])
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
  if skills is null or cardinality(skills) not between 1 and 15 or exists (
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
  if skills is null or cardinality(skills) > 15 or exists (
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

create or replace function public.edit_recruitment_listing(target uuid, fields jsonb, skills text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  cleaned text[];
begin
  if skills is null or cardinality(skills) not between 1 and 15 or exists (
    select 1 from unnest(skills) s where s is null or char_length(btrim(s)) not between 1 and 80
  ) then
    raise exception 'Invalid required skills' using errcode = '22023';
  end if;
  select array_agg(skill order by skill) into cleaned
    from (select distinct lower(btrim(s)) as skill from unnest(skills) s) normalized;

  update public.jobs set
    title = btrim(fields->>'title'),
    location = btrim(fields->>'location'),
    description = btrim(fields->>'description'),
    required_skills = cleaned,
    employment_type = nullif(btrim(fields->>'employment_type'), ''),
    work_arrangement = nullif(btrim(fields->>'work_arrangement'), ''),
    salary_label = nullif(btrim(fields->>'salary_label'), ''),
    show_company_logo = coalesce(fields->>'show_company_logo' = 'Show on this listing', false),
    responsibilities = nullif(btrim(fields->>'responsibilities'), ''),
    required_qualifications = nullif(btrim(fields->>'required_qualifications'), ''),
    preferred_qualifications = nullif(btrim(fields->>'preferred_qualifications'), ''),
    education_requirements = nullif(btrim(fields->>'education_requirements'), ''),
    experience_requirements = nullif(btrim(fields->>'experience_requirements'), ''),
    application_deadline = nullif(fields->>'application_deadline', '')::date
  where id = target and published_at is not null and smarthire_private.is_company_owner(company_id)
    and smarthire_private.can_publish_company_jobs(company_id);
  if not found then
    raise exception 'Published company listing and complete company profile required' using errcode = '42501';
  end if;
end;
$$;

commit;
