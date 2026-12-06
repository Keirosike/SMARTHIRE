begin;

-- Storage objects also have a version column. Qualify the submitted PDF version parameter.
create or replace function public.submit_resume_application(target uuid, employer uuid, version text, share_resume boolean, screen boolean, rank boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  applicant uuid := auth.uid();
begin
  if share_resume is distinct from true or not smarthire_private.is_active_applicant() then
    raise exception 'An active Applicant and resume sharing consent are required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.applicant_details where applicant_id = applicant
    and nullif(btrim(headline), '') is not null and nullif(btrim(location), '') is not null) then
    raise exception 'Complete the required personal information' using errcode = '22023';
  end if;
  if submit_resume_application.version is null or submit_resume_application.version !~ '^[a-f0-9]{64}$' or not exists (
    select 1 from storage.objects where bucket_id = 'applicant-resumes'
      and name = applicant::text || '/applications/' || submit_resume_application.version || '.pdf'
  ) then
    raise exception 'A submitted resume version is required' using errcode = '22023';
  end if;
  perform public.apply_with_profile_resume(target, employer, share_resume);
  update public.job_applications a set submitted_resume_version = submit_resume_application.version,
    screening_consent = screen is true, ranking_consent = screen is true and rank is true,
    screening_status = case when screen is true then 'pending' else 'not_authorized' end,
    matched_skills = '{}'::text[]
  where a.job_id = target and a.applicant_id = applicant;
  if screen is true then
    insert into smarthire_private.resume_screening_requirements
      select target, applicant, jsonb_build_object('required_skills', j.required_skills,
        'required_qualifications', j.required_qualifications, 'preferred_qualifications', j.preferred_qualifications,
        'education_requirements', j.education_requirements, 'experience_requirements', j.experience_requirements)
      from public.jobs j where j.id = target;
  end if;
end;
$$;

commit;
