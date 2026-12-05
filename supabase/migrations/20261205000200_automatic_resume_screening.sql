begin;

-- Same concept rules and scoring weights as the profile preview, with résumé-only evidence.
create function smarthire_private.score_requirements(job public.jobs, evidence_rows jsonb, scorer_version text)
returns jsonb language sql stable set search_path = '' as $$
  with requirements as (
    select 'skill' as kind, 4 as weight, want as label from unnest(job.required_skills) want
    union all
    select sections.kind, sections.weight, btrim(regexp_replace(part, '^[[:space:]•-]+', ''))
    from (values ('required', 4, job.required_qualifications), ('education', 3, job.education_requirements),
      ('experience', 3, job.experience_requirements), ('preferred', 1, job.preferred_qualifications)) sections(kind, weight, body)
    cross join lateral regexp_split_to_table(sections.body, '[\r\n;]+') part
  ), distinct_requirements as (
    select distinct on (kind, lower(label)) kind, weight, label from requirements
    where label <> '' and not smarthire_private.recruitment_sensitive(label)
    order by kind, lower(label), label
  ), evidence as (
    select * from jsonb_to_recordset(evidence_rows) as row(kind text, value text, months integer)
  ), evaluated as (
    select r.*, coalesce(best.category, 'missing') as category, best.source, best.evidence_label,
      case when best.category = 'related' then smarthire_private.recruitment_concept(lower(r.label), true) end as concept,
      coalesce(best.credit, 0) as credit
    from distinct_requirements r
    left join lateral (
      select found.category, source.kind as source, case when source.kind <> 'duty' then source.value end as evidence_label,
        case found.category
        when 'exact' then 1.0 when 'equivalent' then 1.0 when 'related' then 0.5 else 0.0 end as credit
      from evidence source
      cross join lateral (
        select regexp_match(lower(r.label), '^([1-9][0-9]?)\+? years?( of)?[[:space:]]+(.+)$') as duration
      ) parsed
      cross join lateral (
        select case when r.kind = 'experience' and parsed.duration is not null then
          case when source.months >= parsed.duration[1]::integer * 12
            then smarthire_private.recruitment_match(parsed.duration[3], source.value) else 'missing' end
          else smarthire_private.recruitment_match(r.label, source.value) end as category
      ) found
      where found.category <> 'missing' and (
        (r.kind = 'education' and source.kind = 'education')
        or (r.kind = 'experience' and source.kind = 'experience')
        or (r.kind in ('skill', 'required', 'preferred') and source.kind in ('skill', 'experience', 'duty'))
      )
      order by credit desc, case found.category when 'exact' then 0 when 'equivalent' then 1 else 2 end, source.kind, source.value
      limit 1
    ) best on true
  ), totals as (
    select coalesce(round(100 * sum(weight * credit) / nullif(sum(weight), 0))::integer, 0) score,
      count(*) filter (where kind <> 'preferred') required_count,
      count(*) filter (where kind <> 'preferred' and category = 'missing') missing_required,
      coalesce(jsonb_agg(jsonb_build_object('requirement', label, 'kind', kind, 'weight', weight,
        'category', category, 'credit', credit, 'source', source, 'concept', concept, 'evidenceLabel', evidence_label)
        order by case kind when 'skill' then 1 when 'required' then 2 when 'education' then 3 when 'experience' then 4 else 5 end, lower(label)), '[]'::jsonb) as breakdown
    from evaluated
  )
  select jsonb_build_object('version',scorer_version, 'score',score,'breakdown',breakdown,
    'recommended',required_count > 0 and missing_required = 0 and score >= 75)
  from totals;
$$;

create or replace function smarthire_private.recruitment_score(job public.jobs, person uuid, evaluated_on date)
returns jsonb language sql stable set search_path = '' as $$
  with evidence(kind, value, months) as (
    select 'skill' as kind, name as value, null::integer as months from public.applicant_skills where applicant_id = person
    union all
    select 'education', concat_ws(' in ', e.credential, e.field_of_study), null::integer
      from public.applicant_education e where e.applicant_id = person and e.end_date <= evaluated_on
    union all
    select 'experience', e.job_title, case when e.end_date is not null then greatest(0,
      (extract(year from age(least(e.end_date, evaluated_on), e.start_date))::integer * 12)
      + extract(month from age(least(e.end_date, evaluated_on), e.start_date))::integer) end
      from public.applicant_experience e where e.applicant_id = person and e.start_date <= evaluated_on
    union all
    select 'duty', clause, null::integer from public.applicant_experience e
      cross join lateral regexp_split_to_table(e.description, '[\r\n.;]+') clause
      where e.applicant_id = person and e.start_date <= evaluated_on
  )
  select smarthire_private.score_requirements(job, coalesce(jsonb_agg(to_jsonb(evidence)), '[]'::jsonb), 'concept-v1')
  from evidence;
$$;

create function smarthire_private.score_resume_requirements(job public.jobs, extracted jsonb, evaluated_on date)
returns jsonb language sql stable set search_path = '' as $$
  with evidence(kind, value, months) as (
    select 'skill' as kind, entry->>'name' as value, null::integer as months
      from jsonb_array_elements(extracted->'skills') entry
    union all
    select 'skill', entry->>'name', null::integer from jsonb_array_elements(extracted->'certifications') entry
    union all
    select 'duty', entry->>'name', null::integer from jsonb_array_elements(extracted->'projects') entry
    union all
    select 'education', concat_ws(' in ', entry->>'credential', entry->>'field_of_study'), null::integer
      from jsonb_array_elements(extracted->'education') entry
      where entry->>'end_date' is not null and (entry->>'end_date')::date <= evaluated_on
    union all
    select 'experience', entry->>'job_title',
      case when entry->>'end_date' is not null and entry->>'start_date' is not null then greatest(0,
        extract(year from age(least((entry->>'end_date')::date, evaluated_on), (entry->>'start_date')::date))::integer * 12
        + extract(month from age(least((entry->>'end_date')::date, evaluated_on), (entry->>'start_date')::date))::integer) end
      from jsonb_array_elements(extracted->'experience') entry
      where entry->>'start_date' is null or (entry->>'start_date')::date <= evaluated_on
    union all
    select 'duty', clause, null::integer from jsonb_array_elements(extracted->'experience') entry
      cross join lateral regexp_split_to_table(entry->>'description', '[\r\n.;]+') clause
      where entry->>'start_date' is null or (entry->>'start_date')::date <= evaluated_on
  )
  select smarthire_private.score_requirements(job, coalesce(jsonb_agg(to_jsonb(evidence)), '[]'::jsonb), 'concept-v1-resume')
  from evidence;
$$;

alter table public.job_applications
  add column submitted_resume_version text check (submitted_resume_version ~ '^[a-f0-9]{64}$'),
  add column screening_consent boolean not null default false,
  add column ranking_consent boolean not null default false,
  add column screening_status text check (screening_status in ('pending', 'processing', 'completed', 'failed', 'not_authorized')),
  add column screening_started_at timestamptz,
  add column screening_correction text check (length(screening_correction) <= 1000);

create table smarthire_private.resume_screenings (
  applicant_id uuid not null references auth.users(id) on delete cascade,
  version text not null check (version ~ '^[a-f0-9]{64}$'),
  lease uuid,
  result jsonb,
  primary key (applicant_id, version)
);
create table smarthire_private.resume_screening_requirements (
  job_id uuid not null,
  applicant_id uuid not null,
  requirements jsonb not null,
  primary key (job_id, applicant_id),
  foreign key (job_id, applicant_id) references public.job_applications(job_id, applicant_id) on delete cascade
);
alter table smarthire_private.resume_screenings enable row level security;
alter table smarthire_private.resume_screening_requirements enable row level security;
revoke all on smarthire_private.resume_screenings, smarthire_private.resume_screening_requirements from public, anon, authenticated;

create function public.submit_resume_application(target uuid, employer uuid, version text, share_resume boolean, screen boolean, rank boolean)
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
  if version is null or version !~ '^[a-f0-9]{64}$' or not exists (
    select 1 from storage.objects where bucket_id = 'applicant-resumes'
      and name = applicant::text || '/applications/' || version || '.pdf'
  ) then
    raise exception 'A submitted resume version is required' using errcode = '22023';
  end if;
  perform public.apply_with_profile_resume(target, employer, share_resume);
  update public.job_applications a set submitted_resume_version = version,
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

create function public.claim_resume_screening(candidate uuid, target uuid, claim uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  resume_version text;
  cached jsonb;
  held uuid;
begin
  select submitted_resume_version into resume_version from public.job_applications
    where job_id = target and applicant_id = candidate and screening_consent and screening_status = 'pending';
  if not found then return null; end if;
  if not exists (select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.id = candidate and p.role = 'applicant' and p.account_status = 'active'
      and u.email_confirmed_at is not null and not u.is_anonymous) then return null; end if;
  insert into smarthire_private.resume_screenings(applicant_id, version)
    values (candidate, resume_version) on conflict do nothing;
  select result, lease into cached, held from smarthire_private.resume_screenings
    where applicant_id = candidate and version = resume_version for update;
  if held is not null and exists (
    select 1 from public.job_applications where applicant_id = candidate and submitted_resume_version = resume_version
      and screening_status = 'processing' and screening_started_at > clock_timestamp() - interval '2 minutes'
  ) then return null; end if;
  if not exists (select 1 from public.job_applications where job_id = target and applicant_id = candidate
    and screening_status in ('pending', 'processing')) then return null; end if;
  update smarthire_private.resume_screenings set lease = claim
    where applicant_id = candidate and version = resume_version;
  update public.job_applications set screening_status = 'processing', screening_started_at = clock_timestamp()
    where applicant_id = candidate and submitted_resume_version = resume_version and screening_consent
      and screening_status in ('pending', 'processing');
  return jsonb_build_object('version', resume_version, 'cached', cached);
end;
$$;

create function public.finish_resume_screening(candidate uuid, version_key text, claim uuid, extracted jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update smarthire_private.resume_screenings set lease = null, result = coalesce(extracted, result)
    where applicant_id = candidate and version = version_key and lease = claim;
  if not found then return; end if;
  update public.job_applications a set
    screening_status = case when extracted is null then 'failed' else 'completed' end,
    shared_qualifications = case when extracted is not null then jsonb_build_object(
      'skills', coalesce((select jsonb_agg(s->>'name') from jsonb_array_elements(extracted->'skills') s), '[]'::jsonb),
      'education', coalesce((select jsonb_agg(e - 'evidence') from jsonb_array_elements(extracted->'education') e), '[]'::jsonb),
      'experience', coalesce((select jsonb_agg(e - 'evidence' - 'description') from jsonb_array_elements(extracted->'experience') e), '[]'::jsonb),
      'certifications', coalesce((select jsonb_agg(e->>'name') from jsonb_array_elements(extracted->'certifications') e), '[]'::jsonb),
      'projects', coalesce((select jsonb_agg(e->>'name') from jsonb_array_elements(extracted->'projects') e), '[]'::jsonb)
    ) end,
    compatibility = case when extracted is not null and a.ranking_consent
      then smarthire_private.score_resume_requirements(jsonb_populate_record(null::public.jobs, r.requirements),
        extracted, (a.submitted_at at time zone 'Asia/Manila')::date) end
  from smarthire_private.resume_screening_requirements r
  where a.applicant_id = candidate and a.submitted_resume_version = version_key and a.screening_consent
    and a.screening_status in ('pending', 'processing') and r.job_id = a.job_id and r.applicant_id = a.applicant_id;
end;
$$;

create function public.report_screening_correction(target uuid, correction text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not smarthire_private.is_active_applicant() or correction is null or length(btrim(correction)) not between 1 and 1000 then
    raise exception 'Invalid screening correction' using errcode = '22023';
  end if;
  update public.job_applications set screening_correction = btrim(correction)
    where job_id = target and applicant_id = auth.uid() and screening_status = 'completed';
  if not found then raise exception 'No completed screening' using errcode = '22023'; end if;
end;
$$;

create function public.withdraw_resume_screening(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not smarthire_private.is_active_applicant() then
    raise exception 'Active Applicant required' using errcode = '42501';
  end if;
  update public.job_applications set screening_consent = false, ranking_consent = false,
    screening_status = 'not_authorized', shared_qualifications = null, compatibility = null, screening_correction = null
  where job_id = target and applicant_id = auth.uid() and screening_consent;
  if not found then raise exception 'No screening consent to withdraw' using errcode = '22023'; end if;
end;
$$;

revoke all on function smarthire_private.score_requirements(public.jobs,jsonb,text),
  smarthire_private.score_resume_requirements(public.jobs,jsonb,date),
  public.submit_resume_application(uuid,uuid,text,boolean,boolean,boolean),
  public.claim_resume_screening(uuid,uuid,uuid), public.finish_resume_screening(uuid,text,uuid,jsonb),
  public.report_screening_correction(uuid,text), public.withdraw_resume_screening(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.submit_resume_application(uuid,uuid,text,boolean,boolean,boolean) to authenticated;
grant execute on function public.report_screening_correction(uuid,text) to authenticated;
grant execute on function public.withdraw_resume_screening(uuid) to authenticated;
grant execute on function public.claim_resume_screening(uuid,uuid,uuid),
  public.finish_resume_screening(uuid,text,uuid,jsonb) to service_role;
-- The release switches the app to the versioned submission RPC. Existing rows and scores are preserved.
revoke execute on function public.apply_with_profile_resume(uuid,uuid,boolean),
  public.submit_recruitment_application(uuid,uuid,boolean,boolean),
  public.submit_scored_application(uuid,uuid,boolean,boolean) from authenticated;

commit;
