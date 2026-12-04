begin;

alter table public.job_applications add column compatibility jsonb,
  add column compatibility_score integer generated always as ((compatibility->>'score')::integer) stored;
create index job_application_compatibility_idx on public.job_applications
  (job_id, compatibility_score desc nulls last, submitted_at, applicant_id);

-- Directional action/object concepts. Specific technology requirements only use direct evidence.
create function smarthire_private.recruitment_concept(value text, requirement boolean)
returns text language sql immutable set search_path = '' as $$
  select case
    when value ~ '\m(no|not|never|without|learning|unfamiliar|aspiring)\M' then null
    when value ~ '\m(quer(y|ies|ying)|retriev(e|ed|al)|extract(ed|ion)?)\M'
      and value ~ '\m(database(s)?|relational|sql)\M' then 'database-querying'
    when not requirement and value ~ '\m(built|wrote|created|generated|produced|developed)\M'
      and value ~ '\msql\M' and value ~ '\m(report(s|ing)?|dashboard(s)?)\M' then 'database-querying'
    when value ~ '\m(front[ -]?end)\M' and value ~ '\m(develop(ment|er|ed|ing)?|engineer(ing)?)\M' then 'frontend-development'
    when not requirement and value ~ '\m(built|created|implemented|developed|designed)\M'
      and value ~ '\m(responsive|web|react)\M' and value ~ '\m(interface(s)?|web page(s)?|ui)\M' then 'frontend-development'
    when value ~ '\m(customer|client|user)\M' and value ~ '\m(support|assistance|service)\M' then 'customer-support'
    when not requirement and value ~ '\m(resolved|handled|answered|triaged)\M'
      and value ~ '\m(customer(s)?|client(s)?|user(s)?)\M' and value ~ '\m(ticket(s)?|inquir(y|ies)|issue(s)?|request(s)?)\M'
      then 'customer-support'
    when value ~ '\m(spreadsheet(s)?|excel)\M' and value ~ '\m(report(s|ing)?)\M' then 'spreadsheet-reporting'
    when value ~ '\m(inventory|stock)\M' and value ~ '\m(management|control|tracking)\M' then 'inventory-control'
    when not requirement and value ~ '\m(tracked|counted|reconciled|monitored)\M'
      and value ~ '\m(stock|inventory|warehouse)\M' then 'inventory-control'
    when value ~ '\m(data)\M' and value ~ '\m(visuali[sz]ation|visuali[sz]ing)\M' then 'data-visualization'
    when not requirement and value ~ '\m(built|created|designed|developed)\M'
      and value ~ '\m(chart(s)?|graph(s)?)\M' and value ~ '\m(metrics|data|dashboard(s)?)\M' then 'data-visualization'
    else null end
  where not requirement or value !~ '\m(and|or|with|using|react|typescript|javascript|java|python|vue|angular|css|excel)\M'
    or value = 'excel reporting';
$$;

create function smarthire_private.recruitment_sensitive(value text)
returns boolean language sql immutable set search_path = '' as $$
  select value ~* '\m(age|aged|young|youth|old|birth|birthday|gender|male|female|man|woman|men|women|sex|nonbinary|transgender|religion|religious|christian|muslim|catholic|ethnicity|ethnic|race|racial|disability|disabled|marital|married|nationality|photograph|photo|headshot|pregnant|pregnancy|citizenship)\M'
    or value ~* '\m[0-9]{1,2}[ -]*years?[ -]*old\M';
$$;

create function smarthire_private.recruitment_match(wanted text, evidence text)
returns text language sql immutable set search_path = '' as $$
  select case
    when btrim(coalesce(evidence,'')) = '' or smarthire_private.recruitment_sensitive(wanted)
      or smarthire_private.recruitment_sensitive(evidence)
      or lower(evidence) ~ '\m(no|not|never|without|learning|unfamiliar|aspiring)\M' then 'missing'
    when lower(btrim(wanted)) = lower(btrim(evidence)) then 'exact'
    when smarthire_private.canonical_recruitment_skill(wanted) = smarthire_private.canonical_recruitment_skill(evidence) then 'equivalent'
    when smarthire_private.recruitment_concept(lower(btrim(wanted)), true) =
      smarthire_private.recruitment_concept(lower(btrim(evidence)), false) then 'related'
    else 'missing' end;
$$;

-- Shared by private Applicant previews and the transactional application snapshot.
create function smarthire_private.recruitment_score(job public.jobs, person uuid, evaluated_on date)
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
  select jsonb_build_object('version','concept-v1', 'score',score,'breakdown',breakdown,
    'recommended',required_count > 0 and missing_required = 0 and score >= 75)
  from totals;
$$;

create function public.my_job_compatibility(targets uuid[])
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not smarthire_private.is_active_applicant() then
    raise exception 'Active Applicant required' using errcode = '42501';
  end if;
  if coalesce(cardinality(targets), 0) > 20 then
    raise exception 'Too many jobs' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_object_agg(j.id::text, smarthire_private.recruitment_score(j, auth.uid(), (now() at time zone 'Asia/Manila')::date))
    from public.jobs j where j.id = any(targets) and j.published_at is not null and j.closed_at is null
      and (j.application_deadline is null or j.application_deadline >= (now() at time zone 'Asia/Manila')::date)
      and smarthire_private.company_accepts_applications(j.company_id)
  ), '{}'::jsonb);
end;
$$;

create function smarthire_private.recruitment_qualification_snapshot(person uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'headline', (select headline from public.applicant_details where applicant_id = person),
    'skills', coalesce((select jsonb_agg(s.name order by s.name) from (
      select name from public.applicant_skills where applicant_id = person order by name limit 100
    ) s), '[]'::jsonb),
    'education', coalesce((select jsonb_agg(to_jsonb(e)) from (
      select credential, field_of_study, institution from public.applicant_education
      where applicant_id = person order by start_date desc, id limit 20
    ) e), '[]'::jsonb),
    'experience', coalesce((select jsonb_agg(to_jsonb(e)) from (
      select experience.job_title, experience.employer, experience.start_date, experience.end_date
      from public.applicant_experience experience
      where experience.applicant_id = person order by experience.start_date desc, experience.id limit 20
    ) e), '[]'::jsonb)
  );
$$;

create or replace function public.submit_recruitment_application(target uuid, employer uuid, share_resume boolean, share_qualifications boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.apply_with_profile_resume(target, employer, share_resume);
  if share_qualifications is true then
    update public.job_applications a set shared_qualifications = smarthire_private.recruitment_qualification_snapshot(auth.uid())
    where a.job_id = target and a.applicant_id = auth.uid();
  end if;
end;
$$;

create function public.submit_scored_application(target uuid, employer uuid, share_resume boolean, share_qualifications boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.apply_with_profile_resume(target, employer, share_resume);
  if share_qualifications is true then
    update public.job_applications a
      set shared_qualifications = smarthire_private.recruitment_qualification_snapshot(auth.uid()),
        compatibility = smarthire_private.recruitment_score(j, auth.uid(), (a.submitted_at at time zone 'Asia/Manila')::date)
    from public.jobs j
    where j.id = target and a.job_id = target and a.applicant_id = auth.uid();
  end if;
end;
$$;

revoke all on function smarthire_private.recruitment_concept(text,boolean), smarthire_private.recruitment_sensitive(text),
  smarthire_private.recruitment_match(text,text), smarthire_private.recruitment_score(public.jobs,uuid,date),
  smarthire_private.recruitment_qualification_snapshot(uuid),
  public.my_job_compatibility(uuid[]), public.submit_scored_application(uuid,uuid,boolean,boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.my_job_compatibility(uuid[]), public.submit_scored_application(uuid,uuid,boolean,boolean) to authenticated;

commit;
