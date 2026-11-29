begin;

alter table public.applicant_details
  add column no_work_experience boolean not null default false;

grant update (no_work_experience) on public.applicant_details to authenticated;

-- Adding a real entry replaces the applicant's previous declaration.
create function smarthire_private.clear_no_work_experience()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.applicant_details
  set no_work_experience = false
  where applicant_id = new.applicant_id and no_work_experience;
  return new;
end;
$$;

revoke all on function smarthire_private.clear_no_work_experience()
  from public, anon, authenticated, service_role;

create trigger clear_no_work_experience
  after insert on public.applicant_experience
  for each row execute function smarthire_private.clear_no_work_experience();

create function public.add_applicant_skills(skill_names text[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not smarthire_private.is_active_applicant() then
    raise exception 'An active verified Applicant is required' using errcode = '42501';
  end if;

  if coalesce(cardinality(skill_names), 0) not between 1 and 20 then
    raise exception 'Select between one and twenty skills' using errcode = '22023';
  end if;

  insert into public.applicant_skills (applicant_id, name)
  select (select auth.uid()), skill
  from unnest(skill_names) as selected(skill)
  on conflict do nothing;
end;
$$;

revoke all on function public.add_applicant_skills(text[])
  from public, anon, authenticated, service_role;
grant execute on function public.add_applicant_skills(text[]) to authenticated;

commit;
