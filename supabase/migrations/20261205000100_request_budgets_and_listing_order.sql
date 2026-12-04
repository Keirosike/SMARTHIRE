-- The caller can only consume its own budget for an authorized application operation.
create table smarthire_private.request_budgets (
  account_id uuid not null references auth.users(id) on delete cascade,
  operation text not null check (operation in ('resume-analysis', 'resume-upload', 'logo-upload')),
  started_at timestamptz not null,
  attempts integer not null check (attempts > 0),
  primary key (account_id, operation)
);

alter table smarthire_private.request_budgets enable row level security;
revoke all on smarthire_private.request_budgets from public, anon, authenticated;

create function public.consume_request_budget(operation_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  window_length interval;
  max_attempts integer;
  current_time_value timestamptz := clock_timestamp();
begin
  case operation_name
    when 'resume-analysis' then
      if not smarthire_private.is_active_applicant() then return null; end if;
      window_length := interval '10 minutes';
      max_attempts := 5;
    when 'resume-upload' then
      if not smarthire_private.is_active_applicant() then return null; end if;
      window_length := interval '10 minutes';
      max_attempts := 15;
    when 'logo-upload' then
      if not smarthire_private.is_active_employer() then return null; end if;
      window_length := interval '10 minutes';
      max_attempts := 15;
    else
      return null;
  end case;
  if actor is null then return null; end if;

  insert into smarthire_private.request_budgets as budget (account_id, operation, started_at, attempts)
  values (actor, operation_name, current_time_value, 1)
  on conflict (account_id, operation) do update
  set started_at = case when budget.started_at <= current_time_value - window_length then current_time_value else budget.started_at end,
      attempts = case when budget.started_at <= current_time_value - window_length then 1 else budget.attempts + 1 end
  where budget.started_at <= current_time_value - window_length or budget.attempts < max_attempts;
  return found;
end;
$$;

revoke all on function public.consume_request_budget(text) from public, anon, authenticated;
grant execute on function public.consume_request_budget(text) to authenticated;

-- A stable tie-breaker for the default public listing and Applicant history order.
create index open_jobs_recent_stable_idx on public.jobs (published_at desc, id)
  where published_at is not null and closed_at is null;
drop index public.open_jobs_recent;

create index applications_by_applicant_stable_idx
  on public.job_applications (applicant_id, submitted_at desc, job_id);
drop index public.applications_by_applicant;
