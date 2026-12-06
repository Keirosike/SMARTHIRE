begin;

create function smarthire_private.recruitment_text(value text)
returns text language sql immutable strict set search_path = '' as $$
  select btrim(regexp_replace(
    regexp_replace(lower(value), '\m(node|react|next|vue)\s*\.?\s*js\M', '\1js', 'g'),
    '[^[:alnum:]#+/]+', ' ', 'g'));
$$;

create function smarthire_private.recruitment_skill_key(value text)
returns text language sql immutable strict set search_path = '' as $$
  select case normalized
    when 'reactjs' then 'react'
    when 'vuejs' then 'vue'
    when 'postgres' then 'postgresql'
    when 'structured query language' then 'sql'
    when 'object oriented programming' then 'oop'
    when 'restful api' then 'rest api'
    when 'restful apis' then 'rest api'
    when 'rest apis' then 'rest api'
    when 'team work' then 'teamwork'
    when 'version control with git' then 'git'
    when 'communication skills' then 'communication'
    when 'problem solving skills' then 'problem solving'
    else smarthire_private.canonical_recruitment_skill(normalized)
  end from (select smarthire_private.recruitment_text(value) as normalized) normalized;
$$;

create function smarthire_private.recruitment_degree_key(value text)
returns text language sql immutable strict set search_path = '' as $$
  select case
    when normalized ~ '^(bsit|bs it|bs information technology|bs in information technology|bachelor of science (in )?information technology|bachelor (s )?(degree )?(in )?information technology)( (in )?information technology)?$'
      then 'bachelor information technology'
    when normalized ~ '^(bscs|bs cs|bs computer science|bs in computer science|bachelor of science (in )?computer science|bachelor (s )?(degree )?(in )?computer science)( (in )?computer science)?$'
      then 'bachelor computer science'
    when normalized ~ '^(bsis|bs is|bs information systems|bs in information systems|bachelor of science (in )?information systems|bachelor (s )?(degree )?(in )?information systems)( (in )?information systems)?$'
      then 'bachelor information systems'
    when normalized ~ '^(bachelor|bachelor s|bachelor s degree|bachelors degree|bachelor degree|bachelor of science|bs)$'
      then 'bachelor'
    else normalized end
  from (select smarthire_private.recruitment_text(value) as normalized) normalized;
$$;

create function smarthire_private.recruitment_v2_match(wanted text, evidence text, kind text)
returns text language sql immutable set search_path = '' as $$
  with keys as (
    select smarthire_private.recruitment_skill_key(wanted) as requirement,
      smarthire_private.recruitment_skill_key(evidence) as qualification,
      smarthire_private.recruitment_degree_key(wanted) as degree,
      smarthire_private.recruitment_degree_key(evidence) as evidenced_degree
  )
  select case
    when nullif(requirement, '') is null or nullif(qualification, '') is null
      or smarthire_private.recruitment_sensitive(wanted) or smarthire_private.recruitment_sensitive(evidence)
      or lower(evidence) ~ '\m(no|not|never|without|learning|unfamiliar|aspiring|planning to|intend to|want to|hope to)\M' then 'missing'
    when lower(btrim(wanted)) = lower(btrim(evidence)) then 'exact'
    when kind = 'education' then case
      when degree = evidenced_degree or (degree = 'bachelor' and evidenced_degree like 'bachelor %')
        then 'equivalent' else 'missing' end
    when requirement = qualification then 'equivalent'
    when smarthire_private.recruitment_match(wanted, evidence) = 'related' then 'related'
    when (requirement = 'teamwork' and qualification ~ '\m(collaborated|collaboration|collaborative)\M'
      and qualification ~ '\m(team|teams|coworkers|colleagues)\M')
      or (requirement = 'problem solving' and qualification ~ '\m(resolved|diagnosed|troubleshot)\M'
      and qualification ~ '\m(issues|errors|problems|bugs|incidents)\M')
      or (requirement = 'communication' and qualification ~ '\m(communicated|presented|explained)\M')
      or (requirement = 'backend development' and qualification ~ '\m(build(ing)?|built|developed|implemented|created)\M'
      and qualification ~ '\m(apis?|backend|server side)\M') then 'related'
    when length(requirement) >= 2 and cardinality(string_to_array(requirement, ' ')) <= 4
      and position(' ' || requirement || ' ' in ' ' || qualification || ' ') > 0 then 'equivalent'
    else 'missing'
  end from keys;
$$;

create or replace function smarthire_private.score_requirements(job public.jobs, evidence_rows jsonb, scorer_version text)
returns jsonb language sql stable set search_path = '' as $$
  with policy as (
    select body ~* '\m(academic|school|capstone|personal|portfolio) projects?\M.{0,40}\m(accepted|considered|welcome|qualif(y|ies))\M' as accepts_projects,
      body ~* '\m(fresh graduates? .{0,45}(welcome|accepted|encouraged|eligible)|no (prior |professional |work )*experience (is )?(required|necessary|needed))\M' as accepts_entry_level,
      coalesce(job.education_requirements, '') ~* '\m(pursuing|in progress|students?)\M' as accepts_study
    from (select concat_ws(' ', job.description, job.required_qualifications, job.experience_requirements) as body) posting
  ), sections(kind, weight, body) as (
    values ('required', 4, job.required_qualifications), ('education', 3, job.education_requirements),
      ('experience', 3, job.experience_requirements), ('preferred', 1, job.preferred_qualifications)
  ), clauses as (
    select kind, weight, btrim(clause, E' \t\r\n•-.,') as clause
    from sections cross join lateral regexp_split_to_table(
      regexp_replace(body, '\mB\s*\.\s*S\s*\.', 'BS', 'gi'), '[\r\n;•]+|[.!?][[:space:]]+') clause
  ), groups as (
    select 'skill' as kind, 4 as weight, btrim(skill) as label from unnest(job.required_skills) skill
    union all
    select kind, weight, btrim(part, E' \t\r\n•-.,')
    from clauses cross join policy
    cross join lateral regexp_split_to_table(
      case when kind = 'education' then regexp_replace(clause,
        '^(currently )?pursuing (or holding )?(an? )?|^holding (an? )?', '', 'i')
      else regexp_replace(clause, '^(knowledge of|familiarity with|proficiency in|experience (in|with)|competency in)\s+', '', 'i') end,
      case when kind = 'education' or clause ~* ',\s*or\M'
        or (kind = 'experience' and clause !~* '^experience (in|with)\s+') then '(?!)'
        else '[[:space:]]*,[[:space:]]*(and[[:space:]]+)?|[[:space:]]+and[[:space:]]+' end) part
    where not smarthire_private.recruitment_sensitive(clause)
      and clause !~* '\m(fresh graduates? .{0,45}(welcome|accepted|encouraged|eligible)|no (prior |professional |work )*experience (is )?(required|necessary|needed)|(professional |work )?experience is not required)\M'
      and not (kind = 'experience' and clause ~* '\m(academic|school|capstone|personal|portfolio) projects?\M'
        and clause ~* '\m(accepted|considered|welcome|qualif(y|ies))\M')
      and not (kind = 'experience' and (policy.accepts_entry_level or policy.accepts_projects)
        and clause ~* '^[0-9]+([[:space:]]*[-–][[:space:]]*[0-9]+)?\+?[[:space:]]+(months?|years?)\M')
      and not (kind = 'preferred' and clause ~* '^(none|none required|not required|not applicable|n/a)[.]?$')
  ), alternatives as (
    select g.kind, g.weight, g.label,
      array_agg(distinct key order by key) filter (where key <> '') as keys
    from groups g
    cross join lateral regexp_split_to_table(g.label, case when kind = 'education' or g.label ~* ',\s*or\M' then '\s*(,\s*(or\s+)?|\s+or\s+)'
      else '\s+or\s+' end, 'i') choice
    cross join lateral (select case when g.kind = 'education' then smarthire_private.recruitment_degree_key(btrim(choice))
      else smarthire_private.recruitment_skill_key(btrim(choice)) end as key) normalized
    where g.label <> '' and not smarthire_private.recruitment_sensitive(g.label)
    group by g.kind, g.weight, g.label
  ), canonical_groups as (
    select distinct on (family, keys) family, keys, kind, weight, label
    from (
      select *, case when kind in ('education', 'experience') then kind else 'qualification' end as family
      from alternatives where keys is not null
    ) grouped
    order by family, keys, weight desc, case when kind = 'skill' then 0 else 1 end, lower(label)
  ), requirements as (
    select kind, weight, label from canonical_groups g
    where not exists (
      select 1 from canonical_groups stronger
      where stronger.family = g.family and stronger.weight >= g.weight
        and stronger.keys <@ g.keys and cardinality(stronger.keys) < cardinality(g.keys)
    )
  ), evidence as (
    select * from jsonb_to_recordset(evidence_rows)
      as item(kind text, value text, months integer, excerpt text, education_status text)
  ), evaluated as (
    select r.*, coalesce(best.category, 'missing') as category, coalesce(best.credit, 0) as credit,
      best.source, best.evidence_label, best.excerpt
    from requirements r cross join policy
    left join lateral (
      select matched.category, e.kind as source,
        case when e.value !~ '@|\+?[0-9][0-9 ()-]{7,}[0-9]' then e.value end as evidence_label,
        case when not smarthire_private.recruitment_sensitive(e.excerpt)
          and e.excerpt !~ '@|\+?[0-9][0-9 ()-]{7,}[0-9]' then e.excerpt end as excerpt,
        case matched.category when 'related' then 0.5 else 1.0 end as credit
      from evidence e
      cross join lateral regexp_split_to_table(r.label, case when r.kind = 'education' or r.label ~* ',\s*or\M'
        then '\s*(,\s*(or\s+)?|\s+or\s+)' else '\s+or\s+' end, 'i') option
      cross join lateral (select btrim(regexp_replace(option,
        '^(currently )?pursuing (or holding )?(an? )?|^holding (an? )?', '', 'i')) as wanted) requirement
      cross join lateral (
        select regexp_match(lower(requirement.wanted), '^([1-9][0-9]?)\+? years?( of)?[[:space:]]+(.+)$') as duration
      ) timed
      cross join lateral (
        select case when r.kind = 'experience' and timed.duration is not null then
          case when e.kind = 'experience' and e.months >= timed.duration[1]::integer * 12
            then smarthire_private.recruitment_v2_match(timed.duration[3], e.value, r.kind) else 'missing' end
          else smarthire_private.recruitment_v2_match(
            case when r.kind = 'education' and r.label ~* '\mbachelor\M' and requirement.wanted ~* '^(computer science|information systems|information technology)$'
              then 'bachelor degree in ' || requirement.wanted else requirement.wanted end, e.value, r.kind) end as category
      ) matched
      where matched.category <> 'missing' and (
        (r.kind = 'education' and e.kind = 'education' and (policy.accepts_study or e.education_status is distinct from 'in_progress'))
        or (r.kind = 'experience' and (e.kind in ('experience', 'duty') or (e.kind = 'project' and policy.accepts_projects)))
        or (r.kind in ('skill', 'required', 'preferred') and e.kind in ('skill', 'experience', 'duty', 'project', 'certification'))
      )
      order by credit desc, case matched.category when 'exact' then 0 when 'equivalent' then 1 else 2 end,
        (e.excerpt is not null) desc, e.kind, e.value, e.excerpt
      limit 1
    ) best on true
  ), totals as (
    select coalesce(round(100 * sum(weight * credit) / nullif(sum(weight), 0))::integer, 0) as score,
      count(*) filter (where kind <> 'preferred') as required_count,
      count(*) filter (where kind <> 'preferred' and category = 'missing') as missing_required,
      coalesce(jsonb_agg(jsonb_build_object('requirement', label, 'kind', kind, 'weight', weight,
        'category', category, 'credit', credit, 'source', source, 'evidenceLabel', evidence_label, 'evidenceExcerpt', excerpt)
        order by case kind when 'skill' then 1 when 'required' then 2 when 'education' then 3 when 'experience' then 4 else 5 end,
          lower(label)), '[]'::jsonb) as breakdown
    from evaluated
  )
  select jsonb_build_object('version', scorer_version, 'score', score, 'breakdown', breakdown,
    'recommended', required_count > 0 and missing_required = 0 and score >= 75)
  from totals;
$$;

create or replace function smarthire_private.recruitment_score(job public.jobs, person uuid, evaluated_on date)
returns jsonb language sql stable set search_path = '' as $$
  with evidence(kind, value, months, excerpt, education_status) as (
    select 'skill', name, null::integer, null::text, null::text from public.applicant_skills where applicant_id = person
    union all
    select 'education', concat_ws(' in ', e.credential, e.field_of_study), null, null,
      case when e.end_date is null or e.end_date > evaluated_on then 'in_progress' else 'completed' end
    from public.applicant_education e where e.applicant_id = person and e.start_date <= evaluated_on
    union all
    select 'experience', e.job_title,
      extract(year from age(least(coalesce(e.end_date, evaluated_on), evaluated_on), e.start_date))::integer * 12
        + extract(month from age(least(coalesce(e.end_date, evaluated_on), evaluated_on), e.start_date))::integer, null, null
      from public.applicant_experience e where e.applicant_id = person and e.start_date <= evaluated_on
    union all
    select 'duty', clause, null, null, null from public.applicant_experience e
      cross join lateral regexp_split_to_table(e.description, '[\r\n;]+|[.!?][[:space:]]+') clause
      where e.applicant_id = person and e.start_date <= evaluated_on
  )
  select smarthire_private.score_requirements(job, coalesce(jsonb_agg(to_jsonb(evidence)), '[]'::jsonb), 'concept-v2')
  from evidence;
$$;

create or replace function smarthire_private.score_resume_requirements(job public.jobs, extracted jsonb, evaluated_on date)
returns jsonb language sql stable set search_path = '' as $$
  with work as (
    select item, (item->>'start_date')::date as started,
      coalesce((item->>'end_date')::date, case when item->>'evidence' ~* '\m(present|current|ongoing)\M' then evaluated_on end) as ended
    from jsonb_array_elements(extracted->'experience') item
    where item->>'start_date' is null or (item->>'start_date')::date <= evaluated_on
  ), evidence(kind, value, months, excerpt, education_status) as (
    select 'skill', item->>'name', null::integer, item->>'evidence', null::text from jsonb_array_elements(extracted->'skills') item
    union all
    select 'certification', item->>'name', null, item->>'evidence', null from jsonb_array_elements(extracted->'certifications') item
    union all
    select 'project', entry.value, null, item->>'evidence', null from jsonb_array_elements(extracted->'projects') item
      cross join lateral (select item->>'name' as value union all select item->>'description'
        union all select jsonb_array_elements_text(coalesce(item->'skills', '[]'::jsonb))) entry
    union all
    select 'education', concat_ws(' in ', item->>'credential', item->>'field_of_study'), null, item->>'evidence',
      case when item->>'status' = 'in_progress' or (item->>'end_date')::date > evaluated_on
        or item->>'evidence' ~* '\m(pursuing|in progress|expected graduation)\M' then 'in_progress' else item->>'status' end
      from jsonb_array_elements(extracted->'education') item
      where item->>'start_date' is null or (item->>'start_date')::date <= evaluated_on
    union all
    select 'experience', item->>'job_title',
      case when ended is not null and started is not null then greatest(0,
        extract(year from age(least(ended, evaluated_on), started))::integer * 12
        + extract(month from age(least(ended, evaluated_on), started))::integer) end, item->>'evidence', null
      from work
    union all
    select 'duty', clause, null, item->>'evidence', null from work
      cross join lateral regexp_split_to_table(item->>'description', '[\r\n;]+|[.!?][[:space:]]+') clause
    union all
    select 'duty', value, null, item->>'evidence', null from work
      cross join lateral jsonb_array_elements_text(item->'skills') value
  )
  select smarthire_private.score_requirements(job, coalesce(jsonb_agg(to_jsonb(evidence)), '[]'::jsonb), 'concept-v2-resume')
  from evidence;
$$;

revoke all on function smarthire_private.recruitment_text(text), smarthire_private.recruitment_skill_key(text),
  smarthire_private.recruitment_degree_key(text), smarthire_private.recruitment_v2_match(text,text,text)
  from public, anon, authenticated, service_role;

commit;
