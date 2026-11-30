begin;

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  company_name text not null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  location text not null check (char_length(btrim(location)) between 1 and 160),
  description text not null check (char_length(btrim(description)) between 1 and 6000),
  required_skills text[] not null check (cardinality(required_skills) between 1 and 12),
  published_at timestamptz not null default now(),
  closed_at timestamptz
);

create table public.job_applications (
  job_id uuid not null references public.jobs(id),
  applicant_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  job_title text not null,
  company_name text not null,
  applicant_name text not null,
  contact_email text not null,
  matched_skills text[] not null,
  required_skill_count integer not null,
  status text not null default 'submitted' check (status in ('submitted', 'shortlisted', 'declined')),
  submitted_at timestamptz not null default now(),
  primary key (job_id, applicant_id)
);
create index open_jobs_recent on public.jobs (published_at desc) where closed_at is null;
create index jobs_by_company on public.jobs (company_id, published_at desc);
create index applications_by_applicant on public.job_applications (applicant_id, submitted_at desc);

alter table public.jobs enable row level security;
alter table public.job_applications enable row level security;
revoke all on public.jobs, public.job_applications from public, anon, authenticated, service_role;
grant select on public.jobs to anon, authenticated;
grant select on public.job_applications to authenticated;
grant update (status) on public.job_applications to authenticated;

create policy open_jobs_read on public.jobs for select to anon, authenticated using (closed_at is null);
create policy company_jobs_read on public.jobs for select to authenticated
  using (smarthire_private.is_company_owner(company_id));
create policy own_applications_read on public.job_applications for select to authenticated
  using (applicant_id = (select auth.uid()) and (select smarthire_private.is_active_applicant()));
create policy company_applications_read on public.job_applications for select to authenticated
  using (exists (select 1 from public.jobs where id = job_id and smarthire_private.is_company_owner(company_id)));
create policy company_applications_update on public.job_applications for update to authenticated
  using (exists (select 1 from public.jobs where id = job_id and smarthire_private.is_company_owner(company_id)))
  with check (exists (select 1 from public.jobs where id = job_id and smarthire_private.is_company_owner(company_id)));

create function public.publish_job(target uuid, job_title text, job_location text, job_description text, skills text[])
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
    raise exception 'Complete and verify your company first' using errcode = '42501';
  end if;
  if skills is null or cardinality(skills) > 12 or exists (
    select 1 from unnest(skills) s where s is null or char_length(btrim(s)) not between 1 and 80
  ) then
    raise exception 'Invalid required skills' using errcode = '22023';
  end if;
  select array_agg(skill order by skill) into cleaned from (select distinct lower(btrim(s)) as skill from unnest(skills) s) normalized;
  insert into public.jobs (company_id, company_name, title, location, description, required_skills)
    values (target, company_label, btrim(job_title), btrim(job_location), btrim(job_description), cleaned) returning id into job_id;
  return job_id;
end;
$$;

create function public.close_job(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.jobs set closed_at = now()
  where id = target and closed_at is null and smarthire_private.is_company_owner(company_id);
  if not found then
    raise exception 'Open company job required' using errcode = '42501';
  end if;
end;
$$;

create function public.apply_for_job(target uuid, share_contact boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  applicant uuid := auth.uid();
  requirements text[];
  candidate_name text;
  email text;
  matches text[];
  listing_title text;
  company_label text;
begin
  if share_contact is distinct from true or not smarthire_private.is_active_applicant() then
    raise exception 'An active Applicant and consent are required' using errcode = '42501';
  end if;
  select required_skills, title, company_name into requirements, listing_title, company_label from public.jobs
    where id = target and closed_at is null for update;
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

revoke all on function public.publish_job(uuid,text,text,text,text[]), public.close_job(uuid), public.apply_for_job(uuid,boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.publish_job(uuid,text,text,text,text[]), public.close_job(uuid), public.apply_for_job(uuid,boolean)
  to authenticated;

commit;
