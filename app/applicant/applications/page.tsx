import Link from "next/link";
import { ResponsiveTable } from "@/components/shared/ResponsiveTable";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ApplicationStatus, controlClass, PageHeading, Panel, Pagination, ResultState } from "@/components/shared/Workspace";
import { textParam, patternParam, pageParam, listingDate, type SearchParams } from "@/lib/jobs/search";
import { applicationStatuses } from "@/lib/jobs/hiring";

const pageSize = 12;

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const query = textParam(params.q);
  const status = applicationStatuses.find(([value]) => value === params.status)?.[0] ?? "";
  const page = pageParam(params.page);
  const { user } = await requireRole("applicant");
  const client = await createClient();
  let request = client.from("job_applications").select("job_id, status, job_title, company_name, submitted_at").eq("applicant_id", user.id);
  if (query) request = request.or(["job_title", "company_name"].map((field) => field + ".ilike." + patternParam(query)).join(","));
  if (status) request = request.eq("status", status);
  const offset = (page - 1) * pageSize;
  const { data, error } = await request.order("submitted_at", { ascending: false }).order("job_id").range(offset, offset + pageSize);
  const href = (next: number) => "/applicant/applications?" + new URLSearchParams({ q: query, status, page: String(next) });
  return <main className="wrap max-w-5xl space-y-4 py-7">
    <PageHeading title="My applications" description="Search and track the jobs you’ve applied for."
      actions={<Link className="button primary" href="/jobs">Find jobs</Link>} />
    <Panel>
      <form className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,11rem)_auto]" aria-label="Filter applications">
        <label className="grid gap-1 text-sm font-semibold">Job or company<input type="search" name="q" defaultValue={query} maxLength={100} className={controlClass} /></label>
        <label className="grid gap-1 text-sm font-semibold">Status<select name="status" defaultValue={status} className={controlClass}>
          <option value="">All statuses</option>{applicationStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button className="button outline">Filter applications</button>
      </form>
      {(query || status) && <Link href="/applicant/applications" className="inline-flex min-h-11 items-center text-sm text-blue-800 underline">Clear filters</Link>}
    </Panel>
    {error ? <ResultState error>Applications could not be loaded.</ResultState> :
      !data?.length ? <ResultState>{query || status || page > 1 ? "No applications match your search." : "You have no applications yet."}</ResultState> :
        <><ul className="grid gap-3 md:hidden">{data.slice(0, pageSize).map((item) => <li key={item.job_id}>
          <Panel className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="text-lg font-bold">{item.job_title}</h2><p className="muted mt-1 text-sm">{item.company_name}</p>
              {item.submitted_at && <time className="muted text-sm" dateTime={item.submitted_at}>Applied {listingDate(item.submitted_at)}</time>}
            </div>
            <div className="grid justify-items-start gap-1"><ApplicationStatus status={item.status} />
              <Link className="button outline" href={`/applicant/applications/${item.job_id}`}>View application</Link></div>
          </Panel>
        </li>)}</ul>
          <div className="hidden md:block"><ResponsiveTable label="Applications" columns={["Job", "Company", "Applied", "Status"]}>
            {data.slice(0, pageSize).map((item) => <tr key={item.job_id}>
              <th scope="row" className="px-4 py-3 font-semibold">{item.job_title}</th>
              <td className="px-4 py-3">{item.company_name}</td>
              <td className="px-4 py-3">{item.submitted_at ? <time dateTime={item.submitted_at}>{listingDate(item.submitted_at)}</time> : "—"}</td>
              <td className="px-4 py-3"><ApplicationStatus status={item.status} />
                <Link className="ml-2 inline-flex min-h-11 items-center text-blue-800 underline" href={`/applicant/applications/${item.job_id}`}>View application</Link></td>
            </tr>)}
          </ResponsiveTable></div></>}
    {!error && <Pagination page={page} hasNext={(data?.length ?? 0) > pageSize} href={href} />}
  </main>;
}
