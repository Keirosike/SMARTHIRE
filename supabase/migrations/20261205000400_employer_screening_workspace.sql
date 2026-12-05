begin;

-- These reads use existing RLS and the existing active company ownership check.
create function public.employer_screening_totals(target uuid)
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
  cross join lateral (select coalesce(a.screening_started_at, a.submitted_at) >= now() - interval '2 minutes' as recent) s
  where j.company_id = target and smarthire_private.is_company_owner(target);
$$;

create function public.employer_candidate_ranks(target uuid, candidates uuid[])
returns table(applicant_id uuid, rank bigint)
language sql stable security invoker set search_path = '' as $$
  with ranked as (
    select a.applicant_id, row_number() over (order by a.compatibility_score desc nulls last, a.submitted_at, a.applicant_id) as rank
    from public.job_applications a join public.jobs j on j.id = a.job_id
    where a.job_id = target and a.compatibility_score is not null
      and jsonb_array_length(a.compatibility->'breakdown') > 0
      and cardinality(candidates) between 1 and 15
      and smarthire_private.is_company_owner(j.company_id)
  )
  select ranked.applicant_id, ranked.rank from ranked where ranked.applicant_id = any(candidates);
$$;

revoke all on function public.employer_screening_totals(uuid), public.employer_candidate_ranks(uuid,uuid[])
  from public, anon, authenticated, service_role;
grant execute on function public.employer_screening_totals(uuid), public.employer_candidate_ranks(uuid,uuid[]) to authenticated;

commit;
