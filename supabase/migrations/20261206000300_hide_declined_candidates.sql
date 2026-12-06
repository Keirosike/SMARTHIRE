begin;

alter table public.job_applications add column employer_hidden_at timestamptz;

alter policy company_applications_update on public.job_applications using (
  employer_hidden_at is null and exists (
    select 1 from public.jobs j where j.id = job_id and smarthire_private.can_publish_company_jobs(j.company_id)
  )
);

create function public.hide_declined_candidate(target uuid, candidate uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.job_applications a set employer_hidden_at = coalesce(a.employer_hidden_at, now())
    from public.jobs j
    where j.id = target and a.job_id = j.id and a.applicant_id = candidate and a.status = 'declined'
      and smarthire_private.is_company_owner(j.company_id)
      and smarthire_private.can_publish_company_jobs(j.company_id);
  if not found then
    raise exception 'Declined company application required' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.hide_declined_candidate(uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function public.hide_declined_candidate(uuid,uuid) to authenticated;

commit;
