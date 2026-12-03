begin;

alter table public.jobs
  add column employment_type text check (employment_type in ('Full-time', 'Part-time', 'Contract', 'Temporary', 'Internship')),
  add column work_arrangement text check (work_arrangement in ('On-site', 'Hybrid', 'Remote')),
  add column salary_label text check (char_length(btrim(salary_label)) between 1 and 120),
  add column show_company_logo boolean not null default false;

-- Delegate ownership, company readiness, skill validation, and draft locking to the existing RPC.
create function public.save_job_draft_details(
  target uuid, draft uuid, job_title text, job_location text, job_description text, skills text[],
  job_type text, arrangement text, salary text, include_logo boolean
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
begin
  saved := public.save_job_draft(target, draft, job_title, job_location, job_description, skills);
  update public.jobs
    set employment_type = nullif(btrim(job_type), ''),
        work_arrangement = nullif(btrim(arrangement), ''),
        salary_label = nullif(btrim(salary), ''),
        show_company_logo = coalesce(include_logo, false)
    where id = saved and company_id = target and published_at is null and closed_at is null;
  if not found then
    raise exception 'Draft unavailable' using errcode = '42501';
  end if;
  return saved;
end;
$$;

revoke all on function public.save_job_draft_details(uuid,uuid,text,text,text,text[],text,text,text,boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.save_job_draft_details(uuid,uuid,text,text,text,text[],text,text,text,boolean)
  to authenticated;

commit;
