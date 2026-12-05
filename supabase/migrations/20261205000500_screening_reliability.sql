begin;

alter table public.job_applications add column screening_retry_at timestamptz;

alter table smarthire_private.resume_screenings
  add column attempts integer not null default 0 check (attempts between 0 and 4),
  add column next_attempt_at timestamptz,
  add column lease_until timestamptz,
  add column last_failure text;
create index screening_application_queue_idx on public.job_applications (submitted_at, job_id, applicant_id)
  where screening_consent and screening_status in ('pending','processing');

create function public.claim_queued_screening(token uuid, requested_job uuid default null, requested_candidate uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  work record;
  screening smarthire_private.resume_screenings;
  current_time_value timestamptz := clock_timestamp();
begin
  for work in
    select a.applicant_id, a.submitted_resume_version, min(a.submitted_at) as queued_at
    from public.job_applications a
    join public.profiles p on p.id=a.applicant_id
    join auth.users u on u.id=p.id
    left join smarthire_private.resume_screenings s
      on s.applicant_id=a.applicant_id and s.version=a.submitted_resume_version
    where a.screening_consent and a.screening_status in ('pending','processing')
      and a.submitted_resume_version is not null
      and p.role='applicant' and p.account_status='active'
      and u.email_confirmed_at is not null and not u.is_anonymous
      and (requested_job is null or a.job_id=requested_job)
      and (requested_candidate is null or a.applicant_id=requested_candidate)
      and (s.next_attempt_at is null or s.next_attempt_at <= current_time_value)
      and (s.lease is null or coalesce(s.lease_until,a.screening_started_at + interval '2 minutes',current_time_value) <= current_time_value)
    group by a.applicant_id,a.submitted_resume_version
    order by queued_at,a.applicant_id,a.submitted_resume_version
    limit 12
  loop
    insert into smarthire_private.resume_screenings(applicant_id,version)
      values(work.applicant_id,work.submitted_resume_version) on conflict do nothing;
    select * into screening from smarthire_private.resume_screenings
      where applicant_id=work.applicant_id and version=work.submitted_resume_version for update skip locked;
    if not found or screening.lease_until > current_time_value or screening.next_attempt_at > current_time_value then continue; end if;
    if not exists (select 1 from public.job_applications a where a.applicant_id=work.applicant_id
      and a.submitted_resume_version=work.submitted_resume_version and a.screening_consent
      and a.screening_status in ('pending','processing')) then continue; end if;
    if screening.attempts >= 4 and screening.result is null then
      update smarthire_private.resume_screenings set lease=token,last_failure='attempts_exhausted',lease_until=null
        where applicant_id=work.applicant_id and version=work.submitted_resume_version;
      perform public.finish_resume_screening(work.applicant_id,work.submitted_resume_version,token,null);
      continue;
    end if;
    update smarthire_private.resume_screenings set lease=token, lease_until=current_time_value + interval '2 minutes',
      attempts=case when result is null then attempts+1 else attempts end, next_attempt_at=null
      where applicant_id=work.applicant_id and version=work.submitted_resume_version;
    update public.job_applications set screening_status='processing',screening_started_at=current_time_value,screening_retry_at=null
      where applicant_id=work.applicant_id and submitted_resume_version=work.submitted_resume_version
      and screening_consent and screening_status in ('pending','processing');
    return jsonb_build_object('applicant',work.applicant_id,'version',work.submitted_resume_version,'cached',screening.result);
  end loop;
  return null;
end;
$$;

create function public.reserve_screening_request(candidate uuid, version_key text, token uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  tick timestamptz := clock_timestamp();
begin
  if not exists (
    select 1 from smarthire_private.resume_screenings s join public.profiles p on p.id=s.applicant_id
    join auth.users u on u.id=p.id
    join public.job_applications a on a.applicant_id=s.applicant_id and a.submitted_resume_version=s.version
    where s.applicant_id=candidate and s.version=version_key and s.lease=token and s.lease_until>tick
      and a.screening_consent and a.screening_status='processing'
      and p.role='applicant' and p.account_status='active' and u.email_confirmed_at is not null and not u.is_anonymous
  ) then return 'denied'; end if;
  insert into smarthire_private.request_budgets as budget(account_id,operation,started_at,attempts)
    values(candidate,'resume-analysis',tick,1)
  on conflict (account_id,operation) do update
    set started_at=case when budget.started_at <= tick-interval '10 minutes' then tick else budget.started_at end,
      attempts=case when budget.started_at <= tick-interval '10 minutes' then 1 else budget.attempts+1 end
    where budget.started_at <= tick-interval '10 minutes' or budget.attempts<5;
  return case when found then 'allowed' else 'limited' end;
end;
$$;

create function public.settle_queued_screening(candidate uuid, version_key text, token uuid, extracted jsonb, outcome text, retry_seconds integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  attempt integer;
begin
  select attempts into attempt from smarthire_private.resume_screenings
    where applicant_id=candidate and version=version_key and lease=token and lease_until>clock_timestamp() for update;
  if not found then return; end if;
  if not exists(select 1 from public.job_applications where applicant_id=candidate and submitted_resume_version=version_key
    and screening_consent and screening_status='processing') then
    update smarthire_private.resume_screenings set lease=null,lease_until=null
      where applicant_id=candidate and version=version_key;
    return;
  end if;
  update smarthire_private.resume_screenings set last_failure=case when outcome='completed' then null else outcome end,
    lease_until=null
    where applicant_id=candidate and version=version_key;
  if outcome in ('provider_quota','temporary','budget') and attempt<4 then
    update smarthire_private.resume_screenings set lease=null,
      next_attempt_at=clock_timestamp() + make_interval(secs=>greatest(30 * attempt, least(coalesce(retry_seconds,0),86400)))
      where applicant_id=candidate and version=version_key;
    update public.job_applications set screening_status='pending',screening_started_at=clock_timestamp(),
      screening_retry_at=(select next_attempt_at from smarthire_private.resume_screenings where applicant_id=candidate and version=version_key)
      where applicant_id=candidate and submitted_resume_version=version_key and screening_consent and screening_status='processing';
  else
    update public.job_applications set screening_retry_at=null where applicant_id=candidate and submitted_resume_version=version_key and screening_consent;
    perform public.finish_resume_screening(candidate,version_key,token,case when outcome='completed' then extracted end);
  end if;
end;
$$;

-- Report only aggregate orphan inventory until a retention policy has been approved.
create function public.resume_cleanup_inventory()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('unreferenced_versions',count(*))
  from storage.objects o
  where o.bucket_id='applicant-resumes' and o.name ~ '^[a-f0-9-]{36}/applications/[a-f0-9]{64}[.]pdf$'
    and not exists(select 1 from public.job_applications a
      where a.applicant_id::text=split_part(o.name,'/',1) and a.submitted_resume_version=split_part(split_part(o.name,'/',3),'.',1));
$$;

revoke all on function public.claim_queued_screening(uuid,uuid,uuid),public.reserve_screening_request(uuid,text,uuid),
  public.settle_queued_screening(uuid,text,uuid,jsonb,text,integer),public.resume_cleanup_inventory()
  from public,anon,authenticated,service_role;
grant execute on function public.claim_queued_screening(uuid,uuid,uuid),public.reserve_screening_request(uuid,text,uuid),
  public.settle_queued_screening(uuid,text,uuid,jsonb,text,integer),public.resume_cleanup_inventory() to service_role;

create table smarthire_private.screening_score_revisions (
  job_id uuid not null,
  applicant_id uuid not null,
  source uuid not null,
  reason text not null,
  skill text not null,
  original_score jsonb not null,
  original_summary jsonb,
  revised_score jsonb not null,
  created_at timestamptz not null default now(),
  primary key(job_id,applicant_id,skill),
  foreign key(job_id,applicant_id) references public.job_applications(job_id,applicant_id) on delete cascade
);
alter table smarthire_private.screening_score_revisions enable row level security;
revoke all on smarthire_private.screening_score_revisions from public,anon,authenticated;

-- The owner verifies one missing skill against the submitted PDF and records the reason.
create function public.confirm_screening_skill(target uuid, candidate uuid, corrected_skill text, reason_text text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  a public.job_applications;
  evidence jsonb;
  revised jsonb;
  criteria jsonb;
  label text := btrim(corrected_skill);
begin
  if not exists(select 1 from public.jobs j where j.id=target and smarthire_private.is_company_owner(j.company_id)) then
    raise exception 'Company owner required' using errcode='42501';
  end if;
  if coalesce(length(label),0) not between 1 and 80 or coalesce(length(btrim(reason_text)),0) not between 1 and 1000
    or smarthire_private.recruitment_sensitive(label) then
    raise exception 'Invalid correction' using errcode='22023';
  end if;
  select * into a from public.job_applications where job_id=target and applicant_id=candidate for update;
  if not found or not a.screening_consent or not a.ranking_consent or a.screening_status is distinct from 'completed'
    or a.screening_correction is null or a.compatibility is null then
    raise exception 'No authorized correction' using errcode='22023';
  end if;
  select result into evidence from smarthire_private.resume_screenings
    where applicant_id=candidate and version=a.submitted_resume_version;
  select requirements into criteria from smarthire_private.resume_screening_requirements
    where job_id=target and applicant_id=candidate;
  if evidence is null or criteria is null then raise exception 'Evidence unavailable' using errcode='22023'; end if;
  if exists(select 1 from jsonb_array_elements(evidence->'skills') s
    where smarthire_private.canonical_recruitment_skill(s->>'name')=smarthire_private.canonical_recruitment_skill(label))
    or exists(select 1 from smarthire_private.screening_score_revisions r
      where r.job_id=target and r.applicant_id=candidate and r.skill=smarthire_private.canonical_recruitment_skill(label)) then
    raise exception 'Skill already recorded' using errcode='23505';
  end if;
  evidence := jsonb_set(evidence,'{skills}',evidence->'skills' || coalesce((
    select jsonb_agg(jsonb_build_object('name',r.skill)) from smarthire_private.screening_score_revisions r
    where r.job_id=target and r.applicant_id=candidate
  ),'[]'::jsonb) || jsonb_build_array(jsonb_build_object('name',label)));
  revised := smarthire_private.score_resume_requirements(jsonb_populate_record(null::public.jobs,criteria),
    evidence,(a.submitted_at at time zone 'Asia/Manila')::date);
  insert into smarthire_private.screening_score_revisions(job_id,applicant_id,source,reason,skill,original_score,original_summary,revised_score)
    values(target,candidate,auth.uid(),btrim(reason_text),smarthire_private.canonical_recruitment_skill(label),a.compatibility,a.shared_qualifications,revised);
  update public.job_applications set compatibility=revised,
    shared_qualifications=jsonb_set(shared_qualifications,'{reviewed_skills}',
      coalesce(shared_qualifications->'reviewed_skills','[]'::jsonb) || to_jsonb(label)),
    screening_correction=null where job_id=target and applicant_id=candidate;
end;
$$;
revoke all on function public.confirm_screening_skill(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.confirm_screening_skill(uuid,uuid,text,text) to authenticated;

create or replace function public.employer_screening_totals(target uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'total', count(*),
    'shortlisted', count(*) filter (where a.status = 'shortlisted'),
    'pending', count(*) filter (where a.screening_status = 'pending' and s.recent),
    'processing', count(*) filter (where a.screening_status = 'processing' and s.recent),
    'completed', count(*) filter (where a.screening_status = 'completed'),
    'ranked', count(*) filter (where jsonb_array_length(a.compatibility->'breakdown') > 0),
    'recommended', count(*) filter (where a.compatibility->>'recommended' = 'true'),
    'manual_review', count(*) filter (where coalesce(jsonb_array_length(a.compatibility->'breakdown'), 0) = 0 and (
      a.screening_status is null or a.screening_status not in ('pending', 'processing') or not s.recent
    ))
  )
  from public.job_applications a
  join public.jobs j on j.id = a.job_id
  cross join lateral (select coalesce(a.screening_retry_at, a.screening_started_at, a.submitted_at) >= now() - interval '2 minutes' as recent) s
  where j.company_id = target and smarthire_private.is_company_owner(target);
$$;

commit;
