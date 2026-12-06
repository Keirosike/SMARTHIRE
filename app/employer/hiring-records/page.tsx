import Link from "next/link";
import { employerWorkspace } from "@/lib/employer/recruitment";
import { listingDate, pageParam, patternParam, textParam, type SearchParams } from "@/lib/jobs/search";
import { ApplicationStatus, PageHeading, Pagination, ResultState } from "@/components/shared/Workspace";
import { ResponsiveTable } from "@/components/shared/ResponsiveTable";
import { WorkspaceFilters } from "@/components/shared/WorkspaceFilters";

const outcomes = [["hired", "Hired"], ["declined", "Declined"], ["offer_declined", "Offer declined"]] as const;
const path = "/employer/hiring-records";
const pageSize = 15;

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, { client, company, owner, ready, error }] = await Promise.all([searchParams, employerWorkspace()]);
  const page = pageParam(params.page);
  const q = textParam(params.q);
  const status = outcomes.find(([value]) => value === params.status)?.[0] ?? "";
  if (error || !company || !owner || !ready) return <><PageHeading title="Hiring records" />
    <ResultState error={!!error}>Hiring records require a complete company profile and company owner access.</ResultState></>;
  let query = client.from("job_applications").select("job_id, applicant_id, applicant_name, job_title, status, hiring_updated_at, employer_hidden_at, jobs!inner(company_id)")
    .eq("jobs.company_id", company.id).in("status", status ? [status] : outcomes.map(([value]) => value));
  if (q) query = query.or(["applicant_name", "job_title"].map((field) => field + ".ilike." + patternParam(q)).join(","));
  const offset = (page - 1) * pageSize;
  const result = await query.order("hiring_updated_at", { ascending: false, nullsFirst: false })
    .order("submitted_at", { ascending: false }).order("job_id").order("applicant_id").range(offset, offset + pageSize);
  return <>
    <PageHeading title="Hiring records" description="Review hired candidates and applications that ended in a decline." />
    <WorkspaceFilters href={path} q={q} status={status} options={outcomes} label="Filter hiring records" />
    {result.error ? <ResultState error>Hiring records could not be loaded.</ResultState> : !result.data.length ?
      <ResultState>No hiring records match your filters.</ResultState> :
      <ResponsiveTable label="Hiring records table" columns={["Candidate", "Job", "Outcome", "Updated"]}>
        {result.data.slice(0, pageSize).map((row) => <tr key={row.job_id + row.applicant_id}>
          <th scope="row" className="break-words px-4 py-3">
            {row.employer_hidden_at ? row.applicant_name : <Link className="text-blue-800 underline"
              href={`/employer/jobs/${row.job_id}/candidates/${row.applicant_id}`}>{row.applicant_name}</Link>}
          </th>
          <td className="break-words px-4 py-3">{row.job_title}</td>
          <td className="px-4 py-3"><ApplicationStatus status={row.status} /></td>
          <td className="px-4 py-3">{row.hiring_updated_at ? listingDate(row.hiring_updated_at) : "—"}</td>
        </tr>)}
      </ResponsiveTable>}
    {!result.error && <Pagination page={page} hasNext={result.data.length > pageSize}
      href={(next) => path + "?" + new URLSearchParams({ q, status, page: String(next) })} />}
  </>;
}
