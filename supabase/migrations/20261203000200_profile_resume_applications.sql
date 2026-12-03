begin;

-- Earlier applications did not authorize sharing the profile PDF.
alter table public.job_applications add column share_profile_resume boolean not null default false;
revoke execute on function public.apply_for_job(uuid,boolean) from authenticated;

create function smarthire_private.canonical_recruitment_skill(skill text)
returns text language sql immutable strict set search_path = '' as $$
  select case normalized
    when 'ms excel' then 'excel'
    when 'microsoft excel' then 'excel'
    when 'ms word' then 'word'
    when 'microsoft word' then 'word'
    when 'js' then 'javascript'
    when 'ts' then 'typescript'
    when 'react.js' then 'react'
    when 'reactjs' then 'react'
    when 'postgres' then 'postgresql'
    when 'ui/ux design' then 'ui/ux'
    else normalized end
  from (select regexp_replace(lower(btrim(skill)), '[[:space:]]+', ' ', 'g') as normalized) s;
$$;
revoke all on function smarthire_private.canonical_recruitment_skill(text)
  from public, anon, authenticated, service_role;

create function public.apply_with_profile_resume(target uuid, employer uuid, share_resume boolean)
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
  if share_resume is distinct from true or not smarthire_private.is_active_applicant() then
    raise exception 'An active Applicant and consent are required' using errcode = '42501';
  end if;
  select company_id into company from public.jobs where id = target;
  if company is null or company is distinct from employer then
    raise exception 'Applicant consent must identify the hiring company' using errcode = '22023';
  end if;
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
  if not exists (select 1 from storage.objects
    where bucket_id = 'applicant-resumes' and name = applicant::text || '/resume.pdf') then
    raise exception 'An Applicant profile resume is required' using errcode = '22023';
  end if;
  select array(select wanted from unnest(requirements) wanted where exists (
    select 1 from public.applicant_skills s where s.applicant_id = applicant
      and smarthire_private.canonical_recruitment_skill(s.name) = smarthire_private.canonical_recruitment_skill(wanted)
  )) into matches;
  insert into public.job_applications (job_id, applicant_id, job_title, company_name, applicant_name, contact_email, matched_skills, required_skill_count, share_profile_resume)
    values (target, applicant, listing_title, company_label, candidate_name, email, matches, cardinality(requirements), true);
end;
$$;

revoke all on function public.apply_with_profile_resume(uuid,uuid,boolean) from public, anon, authenticated, service_role;
grant execute on function public.apply_with_profile_resume(uuid,uuid,boolean) to authenticated;

commit;
