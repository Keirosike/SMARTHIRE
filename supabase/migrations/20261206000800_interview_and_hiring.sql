begin;

alter table public.job_applications drop constraint job_applications_status_check,
  add constraint job_applications_status_check check (status in (
    'submitted','shortlisted','declined','interview_invited','interview_confirmed',
    'interview_reschedule','interview_declined','interview_completed','offer_sent',
    'offer_accepted','offer_declined','hired'
  )),
  add column hiring_updated_at timestamptz;

-- Legacy status updates remain available before the interview workflow begins.
alter policy company_applications_update on public.job_applications using (
  employer_hidden_at is null and hiring_updated_at is null and exists (
    select 1 from public.jobs j where j.id = job_id and smarthire_private.can_publish_company_jobs(j.company_id)
  )
) with check (
  status in ('submitted','shortlisted','declined') and exists (
    select 1 from public.jobs j where j.id = job_id and smarthire_private.can_publish_company_jobs(j.company_id)
  )
);

create table smarthire_private.hiring_events (
  id bigint generated always as identity primary key,
  job_id uuid not null,
  applicant_id uuid not null,
  stage text not null,
  created_at timestamptz not null default clock_timestamp(),
  interview_at timestamptz,
  details text,
  private_notes text,
  foreign key (job_id, applicant_id) references public.job_applications on delete cascade
);
create index hiring_events_application_idx on smarthire_private.hiring_events(job_id, applicant_id, id);
alter table smarthire_private.hiring_events enable row level security;
revoke all on smarthire_private.hiring_events from public, anon, authenticated, service_role;

create function public.application_hiring_history(target uuid, candidate uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  employer_view boolean;
begin
  select coalesce(smarthire_private.can_publish_company_jobs(j.company_id), false)
    into employer_view
    from public.job_applications a join public.jobs j on j.id = a.job_id
    where a.job_id = target and a.applicant_id = candidate;
  if employer_view is null or not (employer_view or
    (candidate = auth.uid() and smarthire_private.is_active_applicant()) is true) then
    raise exception 'Application access required' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', e.id, 'stage', e.stage, 'created_at', e.created_at,
      'interview_at', e.interview_at, 'details', e.details)
      || case when employer_view then jsonb_build_object('private_notes', e.private_notes) else '{}'::jsonb end
      order by e.id desc)
    from smarthire_private.hiring_events e where e.job_id = target and e.applicant_id = candidate
  ), '[]'::jsonb);
end;
$$;

create function public.advance_application_hiring(target uuid, candidate uuid, next_stage text,
  scheduled_at timestamptz default null, message text default null, employer_notes text default null,
  expected_event bigint default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_status text;
  latest_event bigint;
  interview_time timestamptz;
  employer_view boolean;
begin
  select a.status, coalesce(smarthire_private.can_publish_company_jobs(j.company_id), false)
    into current_status, employer_view
    from public.job_applications a join public.jobs j on j.id = a.job_id
    where a.job_id = target and a.applicant_id = candidate and a.employer_hidden_at is null
    for update of a;
  if not found or not (employer_view or
    (candidate = auth.uid() and smarthire_private.is_active_applicant()) is true) then
    raise exception 'Application access required' using errcode = '42501';
  end if;

  select max(id) into latest_event from smarthire_private.hiring_events where job_id = target and applicant_id = candidate;
  if latest_event is distinct from expected_event then
    raise exception 'Application changed; reload before continuing' using errcode = '22023';
  end if;

  if not (case
    when employer_view then case next_stage
      when 'interview_invited' then current_status in ('shortlisted','interview_invited','interview_confirmed','interview_reschedule','interview_declined','interview_completed')
      when 'interview_completed' then current_status = 'interview_confirmed'
      when 'offer_sent' then current_status = 'interview_completed'
      when 'hired' then current_status = 'offer_accepted'
      when 'declined' then current_status not in ('hired','declined','offer_declined')
      else false end
    else case next_stage
      when 'interview_confirmed' then current_status = 'interview_invited'
      when 'interview_reschedule' then current_status in ('interview_invited','interview_confirmed')
      when 'interview_declined' then current_status in ('interview_invited','interview_confirmed')
      when 'offer_accepted' then current_status = 'offer_sent'
      when 'offer_declined' then current_status = 'offer_sent'
      else false end
    end) then
    raise exception 'Invalid hiring transition' using errcode = '22023';
  end if;

  if next_stage in ('interview_confirmed','interview_completed') then
    select e.interview_at into interview_time from smarthire_private.hiring_events e
      where e.job_id = target and e.applicant_id = candidate and e.stage = 'interview_invited' order by e.id desc limit 1;
  end if;
  if (next_stage = 'interview_invited' and (scheduled_at is null or scheduled_at <= now()))
    or (next_stage = 'interview_confirmed' and (interview_time is null or interview_time <= now()))
    or (next_stage = 'interview_completed' and (interview_time is null or interview_time > now()))
    or (scheduled_at is not null and next_stage <> 'interview_invited')
    or (next_stage in ('interview_invited','offer_sent') and nullif(btrim(message), '') is null)
    or (message is not null and (next_stage not in ('interview_invited','offer_sent','interview_reschedule') or length(message) > 2000))
    or (employer_notes is not null and (not employer_view or next_stage <> 'interview_completed' or length(employer_notes) > 2000)) then
    raise exception 'Invalid hiring details or interview time' using errcode = '22023';
  end if;

  insert into smarthire_private.hiring_events (job_id, applicant_id, stage, interview_at, details, private_notes)
    values (target, candidate, next_stage, scheduled_at, nullif(btrim(message), ''), nullif(btrim(employer_notes), ''));
  update public.job_applications set status = next_stage, hiring_updated_at = clock_timestamp()
    where job_id = target and applicant_id = candidate;
end;
$$;

revoke all on function public.application_hiring_history(uuid,uuid),
  public.advance_application_hiring(uuid,uuid,text,timestamptz,text,text,bigint)
  from public, anon, authenticated, service_role;
grant execute on function public.application_hiring_history(uuid,uuid),
  public.advance_application_hiring(uuid,uuid,text,timestamptz,text,text,bigint) to authenticated;

commit;
