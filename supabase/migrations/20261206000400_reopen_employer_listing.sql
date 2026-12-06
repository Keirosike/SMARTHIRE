begin;

-- Older closures do not record whether a company owner or an admin closed the listing.
alter table public.jobs add column employer_closed boolean not null default false;

create or replace function public.close_job(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.jobs set closed_at = now(), employer_closed = true
  where id = target and published_at is not null and closed_at is null
    and smarthire_private.is_company_owner(company_id);
  if not found then
    raise exception 'Open company job required' using errcode = '42501';
  end if;
end;
$$;

create function public.reopen_job(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.jobs set closed_at = null, employer_closed = false
  where id = target and published_at is not null and closed_at is not null and employer_closed
    and smarthire_private.is_company_owner(company_id)
    and smarthire_private.can_publish_company_jobs(company_id)
    and (application_deadline is null or application_deadline >= (clock_timestamp() at time zone 'Asia/Manila')::date);
  if not found then
    raise exception 'A company-closed listing with a current deadline is required' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.reopen_job(uuid) from public, anon, authenticated, service_role;
grant execute on function public.reopen_job(uuid) to authenticated;

commit;
