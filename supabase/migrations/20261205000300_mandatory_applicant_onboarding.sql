begin;

alter table public.profiles
  add column applicant_onboarding_completed_at timestamptz,
  add column applicant_education_reviewed_at timestamptz;

create function smarthire_private.applicant_onboarding_ready(candidate uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    join auth.users u on u.id = p.id
    join public.applicant_details d on d.applicant_id = p.id
    where p.id = candidate and p.role = 'applicant' and p.account_status = 'active'
      and u.email_confirmed_at is not null and not u.is_anonymous
      and nullif(btrim(p.display_name), '') is not null
      and nullif(btrim(d.headline), '') is not null and nullif(btrim(d.location), '') is not null
      and exists (select 1 from public.applicant_skills s where s.applicant_id = candidate)
      and (d.no_work_experience or exists (select 1 from public.applicant_experience e where e.applicant_id = candidate))
      and exists (select 1 from storage.objects o where o.bucket_id = 'applicant-resumes'
        and o.name = candidate::text || '/resume.pdf')
  );
$$;

-- Existing complete profiles can continue using the application after rollout.
-- The existing resume object can only be written by the server's validated upload route.
update public.profiles p set applicant_onboarding_completed_at = clock_timestamp()
where p.role = 'applicant' and smarthire_private.applicant_onboarding_ready(p.id);

create function public.mark_applicant_education_reviewed()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not smarthire_private.is_active_applicant() then
    raise exception 'Active Applicant required' using errcode = '42501';
  end if;
  update public.profiles set applicant_education_reviewed_at = clock_timestamp() where id = auth.uid()
    and applicant_onboarding_completed_at is null and applicant_education_reviewed_at is null;
end;
$$;

-- Service-only. The application validates the current private PDF bytes before calling this function.
create function public.complete_applicant_onboarding(candidate uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not smarthire_private.applicant_onboarding_ready(candidate) then
    raise exception 'Applicant onboarding requirements are incomplete' using errcode = '22023';
  end if;
  update public.profiles set applicant_onboarding_completed_at = clock_timestamp()
    where id = candidate and role = 'applicant' and account_status = 'active' and applicant_onboarding_completed_at is null;
end;
$$;

create function smarthire_private.require_applicant_onboarding_for_application()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles p where p.id = new.applicant_id
      and p.applicant_onboarding_completed_at is not null) then
    raise exception 'Complete Applicant onboarding before applying' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger require_applicant_onboarding before insert on public.job_applications
  for each row execute function smarthire_private.require_applicant_onboarding_for_application();

revoke all on function smarthire_private.applicant_onboarding_ready(uuid),
  smarthire_private.require_applicant_onboarding_for_application(),
  public.complete_applicant_onboarding(uuid), public.mark_applicant_education_reviewed()
  from public, anon, authenticated, service_role;
grant execute on function public.complete_applicant_onboarding(uuid) to service_role;
grant execute on function public.mark_applicant_education_reviewed() to authenticated;

commit;
