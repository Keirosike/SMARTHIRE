begin;

create function smarthire_private.is_active_applicant()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select smarthire_private.has_verified_email()) and exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'applicant' and account_status = 'active'
  );
$$;

revoke all on function smarthire_private.is_active_applicant()
  from public, anon, authenticated, service_role;
grant execute on function smarthire_private.is_active_applicant() to authenticated;

create table public.applicant_details (
  applicant_id uuid primary key references public.profiles(id) on delete cascade,
  headline text not null check (headline = btrim(headline) and char_length(headline) between 1 and 120),
  location text not null check (location = btrim(location) and char_length(location) between 1 and 120),
  phone text check (char_length(phone) between 1 and 40),
  summary text check (char_length(summary) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.applicant_details enable row level security;
revoke all on public.applicant_details from public, anon, authenticated, service_role;
grant select on public.applicant_details to authenticated;
grant insert (applicant_id, headline, location, phone, summary), update (headline, location, phone, summary) on public.applicant_details to authenticated;
create policy applicant_details_owner on public.applicant_details for all to authenticated
  using (applicant_id = (select auth.uid()) and (select smarthire_private.is_active_applicant()))
  with check (applicant_id = (select auth.uid()) and (select smarthire_private.is_active_applicant()));
create trigger touch_applicant_details_updated_at before update on public.applicant_details
  for each row execute function smarthire_private.touch_updated_at();

create table public.applicant_education (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  institution text not null check (institution = btrim(institution) and char_length(institution) between 1 and 160),
  credential text not null check (credential = btrim(credential) and char_length(credential) between 1 and 160),
  field_of_study text check (char_length(field_of_study) between 1 and 160),
  start_date date not null,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index applicant_education_owner_idx on public.applicant_education (applicant_id);
alter table public.applicant_education enable row level security;
revoke all on public.applicant_education from public, anon, authenticated, service_role;
grant select, delete on public.applicant_education to authenticated;
grant insert (applicant_id, institution, credential, field_of_study, start_date, end_date), update (institution, credential, field_of_study, start_date, end_date) on public.applicant_education to authenticated;
create policy applicant_education_owner on public.applicant_education for all to authenticated
  using (applicant_id = (select auth.uid()) and (select smarthire_private.is_active_applicant()))
  with check (applicant_id = (select auth.uid()) and (select smarthire_private.is_active_applicant()));
create trigger touch_applicant_education_updated_at before update on public.applicant_education
  for each row execute function smarthire_private.touch_updated_at();

create table public.applicant_experience (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  employer text not null check (employer = btrim(employer) and char_length(employer) between 1 and 160),
  job_title text not null check (job_title = btrim(job_title) and char_length(job_title) between 1 and 160),
  description text check (char_length(description) between 1 and 2000),
  start_date date not null,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index applicant_experience_owner_idx on public.applicant_experience (applicant_id);
alter table public.applicant_experience enable row level security;
revoke all on public.applicant_experience from public, anon, authenticated, service_role;
grant select, delete on public.applicant_experience to authenticated;
grant insert (applicant_id, employer, job_title, description, start_date, end_date), update (employer, job_title, description, start_date, end_date) on public.applicant_experience to authenticated;
create policy applicant_experience_owner on public.applicant_experience for all to authenticated
  using (applicant_id = (select auth.uid()) and (select smarthire_private.is_active_applicant()))
  with check (applicant_id = (select auth.uid()) and (select smarthire_private.is_active_applicant()));
create trigger touch_applicant_experience_updated_at before update on public.applicant_experience
  for each row execute function smarthire_private.touch_updated_at();

create table public.applicant_skills (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index applicant_skills_owner_name_idx on public.applicant_skills (applicant_id, lower(name));
alter table public.applicant_skills enable row level security;
revoke all on public.applicant_skills from public, anon, authenticated, service_role;
grant select, delete on public.applicant_skills to authenticated;
grant insert (applicant_id, name), update (name) on public.applicant_skills to authenticated;
create policy applicant_skills_owner on public.applicant_skills for all to authenticated
  using (applicant_id = (select auth.uid()) and (select smarthire_private.is_active_applicant()))
  with check (applicant_id = (select auth.uid()) and (select smarthire_private.is_active_applicant()));
create trigger touch_applicant_skills_updated_at before update on public.applicant_skills
  for each row execute function smarthire_private.touch_updated_at();

-- Save both parts of personal information in one transaction under the caller's RLS.
create function public.save_applicant_details(
  applicant_name text, applicant_headline text, applicant_location text,
  applicant_phone text, applicant_summary text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
begin
  if not smarthire_private.is_active_applicant() then
    raise exception 'An active verified Applicant is required' using errcode = '42501';
  end if;
  insert into public.applicant_details (applicant_id, headline, location, phone, summary)
  values (caller_id, applicant_headline, applicant_location, applicant_phone, applicant_summary)
  on conflict (applicant_id) do update set
    headline = excluded.headline, location = excluded.location,
    phone = excluded.phone, summary = excluded.summary;

  update public.profiles set display_name = applicant_name where id = caller_id;
  if not found then
    raise exception 'Profile update was denied' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.save_applicant_details(text, text, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.save_applicant_details(text, text, text, text, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('applicant-resumes', 'applicant-resumes', false, 5242880, array['application/pdf']);

create policy applicant_resume_read on storage.objects for select to authenticated
  using (
    bucket_id = 'applicant-resumes'
    and name = (select auth.uid())::text || '/resume.pdf'
    and (select smarthire_private.is_active_applicant())
  );

-- Restrictive guards keep unrelated permissive Storage policies out of this bucket.
-- Only listing and authenticated downloads are allowed so users cannot mint signed links.
-- Only the server's privileged Storage client can create, replace, or remove files.
create policy applicant_resume_read_guard on storage.objects as restrictive for select to authenticated
  using (
    bucket_id <> 'applicant-resumes'
    or (name = (select auth.uid())::text || '/resume.pdf'
      and storage.allow_any_operation(array['object.list', 'object.get_authenticated'])
      and (select smarthire_private.is_active_applicant()))
  );
create policy applicant_resume_anon_read_guard on storage.objects as restrictive for select to anon
  using (bucket_id <> 'applicant-resumes');
create policy applicant_resume_insert_guard on storage.objects as restrictive for insert to anon, authenticated
  with check (bucket_id <> 'applicant-resumes');
create policy applicant_resume_update_guard on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id <> 'applicant-resumes') with check (bucket_id <> 'applicant-resumes');
create policy applicant_resume_delete_guard on storage.objects as restrictive for delete to anon, authenticated
  using (bucket_id <> 'applicant-resumes');

commit;
