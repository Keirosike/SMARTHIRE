begin;

create function public.delete_listing_with_applications(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.jobs
  where id = target and smarthire_private.is_company_owner(company_id)
  for update;
  if not found then
    raise exception 'Company listing unavailable' using errcode = '42501';
  end if;

  delete from public.job_applications where job_id = target;
  delete from public.jobs where id = target;
end;
$$;

revoke all on function public.delete_listing_with_applications(uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_listing_with_applications(uuid) to authenticated;

commit;
