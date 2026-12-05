import Link from "next/link";
import { ResponsiveTable } from "@/components/shared/ResponsiveTable";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ApplicationStatus, controlClass, PageHeading, Panel, Pagination, ResultState } from "@/components/shared/Workspace";
import { textParam, patternParam, pageParam, listingDate, type SearchParams } from "@/lib/jobs/search";
import { screeningInProgress, screeningLabel } from "@/lib/jobs/screening-status";
import { ScreeningRefresh } from "@/components/jobs/ScreeningRefresh";
import { JobAction } from "@/components/jobs/JobAction";
import { reportScreeningCorrection, withdrawScreening } from "@/app/jobs/actions";
import { ConfirmedAction } from "@/components/shared/ConfirmedAction";
import type { Compatibility } from "@/lib/jobs/compatibility";

const pageSize = 12;

function Screening({ item }: { item: { job_id: string; screening_status: string | null; screening_retry_at: string | null; screening_started_at: string | null;
  screening_correction: string | null; submitted_at: string; shared_qualifications: { skills?: string[] } | null;
  compatibility: Compatibility | null } }) {
  const label = screeningLabel(item.screening_status, item.screening_retry_at ?? item.screening_started_at ?? item.submitted_at);
  if (!label) return null;
  return <div className="grid max-w-full gap-2 text-sm">
    <p>{label}</p>
    {item.screening_status === "completed" && <details>
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-blue-800">Report a screening correction</summary>
      <div className="mb-3 space-y-1 break-words">
        <p>Extracted skills {item.shared_qualifications?.skills?.join(", ") || "None found"}</p>
        {!!item.compatibility?.breakdown.length && <ul className="list-inside list-disc">
          {item.compatibility.breakdown.map((entry) => <li key={entry.kind + entry.requirement}>{entry.requirement} · {entry.category}</li>)}
        </ul>}
      </div>
      <JobAction action={reportScreeningCorrection.bind(null, item.job_id)} label="Send correction" success="Correction sent for employer review.">
        <label className="grid gap-1">Qualification to correct
          <textarea name="correction" maxLength={1000} required className={controlClass} defaultValue={item.screening_correction ?? ""} />
        </label>
      </JobAction>
    </details>}
    {item.screening_status !== "not_authorized" && <ConfirmedAction action={withdrawScreening.bind(null, item.job_id)}
      label="Withdraw AI consent" success="AI consent withdrawn." description="The employer will retain your application and submitted PDF for manual review. Extracted qualifications and the score will be removed from their view." />}
  </div>;
}

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const query = textParam(params.q);
  const status = ["submitted", "shortlisted", "declined"].find((value) => value === params.status) ?? "";
  const page = pageParam(params.page);
  const { user } = await requireRole("applicant");
  const client = await createClient();
  let request = client.from("job_applications").select("job_id, status, job_title, company_name, submitted_at, screening_status, screening_retry_at, screening_started_at, screening_correction, shared_qualifications, compatibility").eq("applicant_id", user.id);
  if (query) request = request.or(["job_title", "company_name"].map((field) => field + ".ilike." + patternParam(query)).join(","));
  if (status) request = request.eq("status", status);
  const offset = (page - 1) * pageSize;
  const { data, error } = await request.order("submitted_at", { ascending: false }).order("job_id").range(offset, offset + pageSize);
  const activeScreenings = data?.slice(0, pageSize).filter((item) => screeningInProgress(item.screening_status, item.screening_retry_at ?? item.screening_started_at ?? item.submitted_at)) ?? [];
  const retryAt = activeScreenings.map((item) => item.screening_retry_at ?? "").sort()[0] || undefined;
  const href = (next: number) => "/applicant/applications?" + new URLSearchParams({ q: query, status, page: String(next) });
  return <main className="wrap max-w-5xl space-y-4 py-7">
    {activeScreenings.length > 0 && <ScreeningRefresh retryAt={retryAt} />}
    <PageHeading title="My applications" description="Search and track the jobs you’ve applied for."
      actions={<Link className="button primary" href="/jobs">Find jobs</Link>} />
    <Panel>
      <form className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,11rem)_auto]" aria-label="Filter applications">
        <label className="grid gap-1 text-sm font-semibold">Job or company<input type="search" name="q" defaultValue={query} maxLength={100} className={controlClass} /></label>
        <label className="grid gap-1 text-sm font-semibold">Status<select name="status" defaultValue={status} className={controlClass}>
          <option value="">All statuses</option><option value="submitted">Submitted</option><option value="shortlisted">Shortlisted</option><option value="declined">Declined</option>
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
            <ApplicationStatus status={item.status} />
            <Screening item={item} />
          </Panel>
        </li>)}</ul>
          <div className="hidden md:block"><ResponsiveTable label="Applications" columns={["Job", "Company", "Applied", "Status"]}>
            {data.slice(0, pageSize).map((item) => <tr key={item.job_id}>
              <th scope="row" className="px-4 py-3 font-semibold">{item.job_title}</th>
              <td className="px-4 py-3">{item.company_name}</td>
              <td className="px-4 py-3">{item.submitted_at ? <time dateTime={item.submitted_at}>{listingDate(item.submitted_at)}</time> : "—"}</td>
              <td className="px-4 py-3"><ApplicationStatus status={item.status} /><Screening item={item} /></td>
            </tr>)}
          </ResponsiveTable></div></>}
    {!error && <Pagination page={page} hasNext={(data?.length ?? 0) > pageSize} href={href} />}
  </main>;
}
