import Link from "next/link";
import { employerWorkspace, listingFilters, listingState, todayInManila, type RecruitmentListing } from "@/lib/employer/recruitment";
import { listingDate, pageParam, patternParam, textParam, type SearchParams } from "@/lib/jobs/search";
import { PageHeading, Panel, Pagination, ResultState } from "@/components/shared/Workspace";
import { WorkspaceFilters } from "@/components/shared/WorkspaceFilters";
import { ConfirmedAction } from "@/components/shared/ConfirmedAction";
import { publishDraft, closeJob, deleteJobListing, reopenJob } from "@/app/jobs/actions";
import { JobAction } from "@/components/jobs/JobAction";

type ListingSummary = Pick<RecruitmentListing, "id" | "title" | "location" | "published_at" | "closed_at" | "application_deadline">
  & { employer_closed: boolean; job_applications: { count: number }[] };

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const q = textParam(params.q);
  const status = listingFilters.find(([value]) => value === params.status)?.[0] ?? "";
  const page = pageParam(params.page);
  const { client, company, owner, ready, error } = await employerWorkspace();
  let result = null;
  if (company && owner && !error) {
    let query = client.from("jobs").select("id,title,location,published_at,closed_at,employer_closed,application_deadline,job_applications(count)").eq("company_id", company.id);
    if (q) query = query.or(["title", "location"].map((field) => field + ".ilike." + patternParam(q)).join(","));
    if (status === "draft") query = query.is("published_at", null).is("closed_at", null);
    if (status === "closed") query = query.not("closed_at", "is", null);
    if (status === "expired") query = query.is("closed_at", null).not("published_at", "is", null).lt("application_deadline", todayInManila());
    if (status === "published") query = query.is("closed_at", null).not("published_at", "is", null)
      .or("application_deadline.is.null,application_deadline.gte." + todayInManila());
    const offset = (page - 1) * 12;
    result = await query.order("published_at", { ascending: false, nullsFirst: false }).order("id").range(offset, offset + 12).returns<ListingSummary[]>();
  }
  const href = "/employer/jobs";
  return <>
    <PageHeading title="Manage jobs" description="Edit listings and review applications."
      actions={<Link className="button primary" href="/employer/jobs/new">Post a job</Link>} />
    {error || result?.error ? <ResultState error>Company jobs could not be loaded.</ResultState> : !owner ? (
      <ResultState>Only company owners can manage jobs. <Link href="/employer/company" className="text-blue-800 underline">Open company profile</Link>.</ResultState>
    ) : <>
      <WorkspaceFilters href={href} q={q} status={status} options={listingFilters} label="Filter employer jobs" />
      {!result?.data?.length ? <ResultState>No listings match your filters.</ResultState> :
        <ul className="grid gap-3">{result.data.slice(0, 12).map((job) => {
          const state = listingState(job);
          const applicationCount = job.job_applications?.[0]?.count;
          return <li key={job.id}><Panel className="space-y-3">
            <div><h2 className="text-lg font-bold">{job.title}</h2>
              <p className="muted text-sm">{job.location} · <span className="capitalize">{state}</span>
                {job.published_at && " · Posted " + listingDate(job.published_at)}
                {ready && " · " + (applicationCount ?? 0) + " applications"}</p>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              {ready && <Link className="button outline" href={href + "/" + job.id + "/edit"}>{state === "draft" ? "Edit draft" : "Edit listing"}</Link>}
              {state === "draft" && ready && <>
                <Link className="button outline" href={href + "/" + job.id + "/preview"}>Preview draft</Link>
                <JobAction action={publishDraft.bind(null, job.id)} label="Publish job" success="Job published." />
              </>}
              {job.published_at && ready && <Link className="button primary" href={href + "/" + job.id + "/candidates"}>Review candidates</Link>}
              {state === "published" && ready && <Link className="button outline" href={"/jobs/" + job.id}>View published job</Link>}
              {job.published_at && !job.closed_at && <ConfirmedAction action={closeJob.bind(null, job.id)} label="Close listing"
                description="The listing will stop accepting new applications. Existing applications remain available." success="Listing closed." />}
              {ready && job.published_at && state === "closed" && job.employer_closed && <ConfirmedAction
                action={reopenJob.bind(null, job.id)} label="Reopen listing"
                description="Make this listing public and accept new applications again." success="Listing reopened." />}
              <ConfirmedAction
                action={deleteJobListing.bind(null, job.id)} label={state === "draft" ? "Delete draft" : "Delete listing"}
                description={`Permanently delete “${job.title}” and all its applications? The applications will disappear from applicants’ histories. This cannot be undone.`}
                success="Listing deleted." />
            </div>
          </Panel></li>;
        })}</ul>}
      <Pagination page={page} hasNext={(result?.data?.length ?? 0) > 12} href={(next) => href + "?" + new URLSearchParams({ q, status, page: String(next) })} />
    </>}
  </>;
}
