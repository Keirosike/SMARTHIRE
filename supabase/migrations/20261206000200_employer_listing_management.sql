begin;

create function public.edit_recruitment_listing(target uuid, fields jsonb, skills text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  cleaned text[];
begin
  if skills is null or cardinality(skills) not between 1 and 12 or exists (
    select 1 from unnest(skills) s where s is null or char_length(btrim(s)) not between 1 and 80
  ) then
    raise exception 'Invalid required skills' using errcode = '22023';
  end if;
  select array_agg(skill order by skill) into cleaned
    from (select distinct lower(btrim(s)) as skill from unnest(skills) s) normalized;

  update public.jobs set
    title = btrim(fields->>'title'),
    location = btrim(fields->>'location'),
    description = btrim(fields->>'description'),
    required_skills = cleaned,
    employment_type = nullif(btrim(fields->>'employment_type'), ''),
    work_arrangement = nullif(btrim(fields->>'work_arrangement'), ''),
    salary_label = nullif(btrim(fields->>'salary_label'), ''),
    show_company_logo = coalesce(fields->>'show_company_logo' = 'Show on this listing', false),
    responsibilities = nullif(btrim(fields->>'responsibilities'), ''),
    required_qualifications = nullif(btrim(fields->>'required_qualifications'), ''),
    preferred_qualifications = nullif(btrim(fields->>'preferred_qualifications'), ''),
    education_requirements = nullif(btrim(fields->>'education_requirements'), ''),
    experience_requirements = nullif(btrim(fields->>'experience_requirements'), ''),
    application_deadline = nullif(fields->>'application_deadline', '')::date
  where id = target and published_at is not null and smarthire_private.is_company_owner(company_id)
    and smarthire_private.can_publish_company_jobs(company_id);
  if not found then
    raise exception 'Published company listing and complete company profile required' using errcode = '42501';
  end if;
end;
$$;

create function public.delete_recruitment_listing(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.jobs where id = target and smarthire_private.is_company_owner(company_id);
  if not found then
    raise exception 'Company listing unavailable' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.edit_recruitment_listing(uuid,jsonb,text[]), public.delete_recruitment_listing(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.edit_recruitment_listing(uuid,jsonb,text[]), public.delete_recruitment_listing(uuid)
  to authenticated;

commit;
