import Link from "next/link";
import { redirect } from "next/navigation";
import { employerWorkspace, listingFilters, listingState, todayInManila } from "@/lib/employer/recruitment";
import { ApplicationStatus, PageHeading, Panel, ResultState } from "@/components/shared/Workspace";
import { Statistics } from "@/components/shared/Statistics";
import { WorkspaceFilters } from "@/components/shared/WorkspaceFilters";
import { BriefcaseBusiness } from "lucide-react";
import { listingDate } from "@/lib/jobs/search";
import { screeningLabel } from "@/lib/jobs/screening-status";
import { ScreeningRefresh } from "@/components/jobs/ScreeningRefresh";
import { z } from "zod";

type Job = { id: string; title: string; published_at: string | null; closed_at: string | null;
  application_deadline: string | null; job_applications: { count: number }[] };
type Application = { job_id: string; applicant_id: string; applicant_name: string; job_title: string; status: string; submitted_at: string;
  screening_status: string | null; screening_retry_at: string | null; screening_started_at: string | null };
const count = z.number().int().nonnegative();
const screeningTotals = z.object({ total: count, shortlisted: count, pending: count, processing: count,
  completed: count, ranked: count, recommended: count, manual_review: count });

export default async function Page({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const { step } = await searchParams;
  if (typeof step === "string") redirect("/employer/company/edit?" + new URLSearchParams({ step }));
  const { client, company, owner, ready, error } = await employerWorkspace();
  return <>
    <PageHeading title="Employer Dashboard" description={company ? "Manage recruitment for " + company.name + "." : "Complete your company profile to start hiring."}
      actions={<Link className="button inverse" href={ready ? "/employer/jobs/new" : "/employer/company"}>{ready ? "Post a job" : "Company profile"}</Link>} />
    {error ? <ResultState error>Recruitment information could not be loaded.</ResultState> : owner && company ? (
      <Dashboard client={client} companyId={company.id} ready={ready} />
    ) : <Panel className="space-y-3">
      <h2 className="text-lg font-bold">{company ? "Company member access" : "Set up your company"}</h2>
      <p className="muted">{company ? "The company owner manages jobs and applications." : "Add company information, contact details, and a representative."}</p>
      <Link className="button outline" href={company ? "/employer/company" : "/employer/company/edit"}>{company ? "View company" : "Start company setup"}</Link>
    </Panel>}
  </>;
}

async function Dashboard({ client, companyId, ready }: {
  client: Awaited<ReturnType<typeof employerWorkspace>>["client"]; companyId: string; ready: boolean;
}) {
  const jobs = () => client.from("jobs").select("id", { count: "exact", head: true }).eq("company_id", companyId);
  const [active, draft, closed, screening, listings, recent] = await Promise.all([
    ready ? jobs().is("closed_at", null).not("published_at", "is", null)
      .or("application_deadline.is.null,application_deadline.gte." + todayInManila()) : null,
    jobs().is("closed_at", null).is("published_at", null),
    jobs().not("closed_at", "is", null),
    ready ? client.rpc("employer_screening_totals", { target: companyId }) : null,
    client.from("jobs").select("id,title,published_at,closed_at,application_deadline,job_applications(count)")
      .eq("company_id", companyId).order("published_at", { ascending: false, nullsFirst: false }).order("id").limit(6).returns<Job[]>(),
    ready ? client.from("job_applications").select("job_id,applicant_id,applicant_name,job_title,status,submitted_at,screening_status,screening_retry_at,screening_started_at,jobs!inner(company_id)")
      .eq("jobs.company_id", companyId).is("employer_hidden_at", null).order("submitted_at", { ascending: false }).order("job_id").order("applicant_id").limit(6).returns<Application[]>() : null,
  ]);
  const totals = screeningTotals.safeParse(screening?.data).data;
  return <>
    {!!(totals?.pending || totals?.processing) && <ScreeningRefresh />}
    {!ready && <ResultState>Complete your company profile to manage applications and publish jobs.</ResultState>}
    <WorkspaceFilters href="/employer/jobs" q="" status="" options={listingFilters} label="Find a company listing" />
    <Statistics items={[["Active jobs", ready ? active?.count : 0], ["Draft jobs", draft.count], ["Closed jobs", closed.count],
      ["Total applications", totals?.total], ["Shortlisted applications", totals?.shortlisted]]} />
    {ready && <section aria-labelledby="screening-overview" className="space-y-3">
      <h2 id="screening-overview" className="text-lg font-bold">Application screening</h2>
      {!totals ? <ResultState error>Screening totals could not be loaded.</ResultState> : <Statistics items={[
        ["Pending screening", totals?.pending], ["Being screened", totals?.processing], ["Screened", totals?.completed],
        ["Ranked", totals?.ranked], ["Shortlist recommendations", totals?.recommended], ["Manual review", totals?.manual_review],
      ]} />}
    </section>}
    <div className="grid items-start gap-4">
      <Panel className="space-y-3">
        <h2 className="text-lg font-bold">Recent applications</h2>
        {recent?.error ? <p role="alert">Recent applications could not be loaded.</p> : recent?.data?.length ? (
          <ul className="divide-y divide-slate-200">{recent.data.map((item) => <li key={item.job_id + item.applicant_id} className="flex flex-wrap justify-between gap-2 py-2">
            <div><p className="font-semibold">{item.applicant_name}</p>
              <Link className="text-sm text-blue-800 underline" href={"/employer/jobs/" + item.job_id + "/candidates"}>{item.job_title}</Link>
              <p className="muted text-sm">{listingDate(item.submitted_at)}</p></div>
            <div><ApplicationStatus status={item.status} />
              {item.screening_status && <p className="muted mt-1 text-xs">{screeningLabel(item.screening_status, item.screening_retry_at ?? item.screening_started_at ?? item.submitted_at)}</p>}
            </div>
          </li>)}</ul>
        ) : <p className="muted text-sm">Your recent applications will appear here.</p>}
        <Link className="button outline" href="/employer/candidates">Review candidates</Link>
      </Panel>
      <Panel className="space-y-3">
        <h2 className="text-lg font-bold">Listing activity</h2>
        {listings.error ? <p role="alert">Listings could not be loaded.</p> : listings.data?.length ? (
          <ul className="role-grid">{listings.data.map((job) => {
            const destination = "/employer/jobs/" + job.id + (job.published_at ? "/candidates" : "/edit");
            return <li key={job.id} className="role-card space-y-3">
              <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-hire-pale text-hire-dark"><BriefcaseBusiness size={17} /></span>
              <h3>{job.title}</h3>
              <ApplicationStatus status={listingState(job)} />
              {ready && <p className="muted text-sm">{job.job_applications?.[0]?.count ?? 0} applications</p>}
              <Link className="button outline" href={destination}>{job.published_at ? "Review candidates" : "Edit draft"}</Link>
            </li>;
          })}</ul>
        ) : <p className="muted text-sm">No listings yet.</p>}
        <Link className="button outline" href="/employer/jobs">Manage jobs</Link>
      </Panel>
    </div>
  </>;
}
