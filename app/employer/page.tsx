import Link from "next/link";
import { redirect } from "next/navigation";
import { employerWorkspace, listingState, todayInManila } from "@/lib/employer/recruitment";
import { ApplicationStatus, PageHeading, Panel, ResultState } from "@/components/shared/Workspace";
import { Statistics } from "@/components/shared/Statistics";
import { ResponsiveTable } from "@/components/shared/ResponsiveTable";
import { listingDate } from "@/lib/jobs/search";

type Job = { id: string; title: string; published_at: string | null; closed_at: string | null;
  application_deadline: string | null; job_applications: { count: number }[] };
type Application = { job_id: string; applicant_id: string; applicant_name: string; job_title: string; status: string; submitted_at: string };

export default async function Page({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const { step } = await searchParams;
  if (typeof step === "string") redirect("/employer/company/edit?" + new URLSearchParams({ step }));
  const { client, company, owner, ready, error } = await employerWorkspace();
  return <>
    <PageHeading title="Employer Dashboard" description={company ? "Manage recruitment for " + company.name + "." : "Complete your company profile to start hiring."}
      actions={<Link className="button primary" href={ready ? "/employer/jobs/new" : "/employer/company"}>{ready ? "Post a job" : "Company profile"}</Link>} />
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
  const applications = () => client.from("job_applications").select("job_id, jobs!inner(company_id)", { count: "exact", head: true }).eq("jobs.company_id", companyId);
  const [active, draft, closed, total, shortlisted, listings, recent] = await Promise.all([
    ready ? jobs().is("closed_at", null).not("published_at", "is", null)
      .or("application_deadline.is.null,application_deadline.gte." + todayInManila()) : null,
    jobs().is("closed_at", null).is("published_at", null),
    jobs().not("closed_at", "is", null),
    ready ? applications() : null,
    ready ? applications().eq("status", "shortlisted") : null,
    client.from("jobs").select("id,title,published_at,closed_at,application_deadline,job_applications(count)")
      .eq("company_id", companyId).order("published_at", { ascending: false, nullsFirst: false }).order("id").limit(6).returns<Job[]>(),
    ready ? client.from("job_applications").select("job_id,applicant_id,applicant_name,job_title,status,submitted_at,jobs!inner(company_id)")
      .eq("jobs.company_id", companyId).order("submitted_at", { ascending: false }).limit(6).returns<Application[]>() : null,
  ]);
  return <>
    {!ready && <ResultState>Complete your company profile to manage applications and publish jobs.</ResultState>}
    <Statistics items={[["Active jobs", ready ? active?.count : 0], ["Draft jobs", draft.count], ["Closed jobs", closed.count],
      ["Total applications", total?.count], ["Shortlisted applications", shortlisted?.count]]} />
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Panel className="space-y-3">
        <h2 className="text-lg font-bold">Recent applications</h2>
        {recent?.error ? <p role="alert">Recent applications could not be loaded.</p> : recent?.data?.length ? (
          <ul className="divide-y divide-slate-200">{recent.data.map((item) => <li key={item.job_id + item.applicant_id} className="flex flex-wrap justify-between gap-2 py-2">
            <div><p className="font-semibold">{item.applicant_name}</p>
              <Link className="text-sm text-blue-800 underline" href={"/employer/jobs/" + item.job_id + "/candidates"}>{item.job_title}</Link>
              <p className="muted text-sm">{listingDate(item.submitted_at)}</p></div>
            <div><ApplicationStatus status={item.status} /></div>
          </li>)}</ul>
        ) : <p className="muted text-sm">Your recent applications will appear here.</p>}
        <Link className="button outline" href="/employer/candidates">Review candidates</Link>
      </Panel>
      <Panel className="space-y-3">
        <h2 className="text-lg font-bold">Listing activity</h2>
        {listings.error ? <p role="alert">Listings could not be loaded.</p> : listings.data?.length ? (
          <><ul className="divide-y divide-slate-200 xl:hidden">{listings.data.map((job) => <li key={job.id} className="py-2">
            <Link className="font-semibold text-blue-900 hover:underline" href={"/employer/jobs/" + job.id + (job.published_at ? "/candidates" : "/edit")}>{job.title}</Link>
            <p className="muted text-sm capitalize">{listingState(job)}
              {job.closed_at ? " " + listingDate(job.closed_at) : job.published_at ? " " + listingDate(job.published_at) : ""}
              {ready && " · " + (job.job_applications?.[0]?.count ?? 0) + " applications"}</p>
          </li>)}</ul>
          <div className="hidden xl:block">
            <ResponsiveTable label="Listing activity" columns={["Job", "Status", "Applications"]}>
              {listings.data.map((job) => <tr key={job.id}>
                <th scope="row" className="break-words px-4 py-3 text-left">
                  <Link className="text-blue-900 hover:underline" href={"/employer/jobs/" + job.id + (job.published_at ? "/candidates" : "/edit")}>{job.title}</Link>
                </th>
                <td className="px-4 py-3 capitalize">{listingState(job)}</td>
                <td className="px-4 py-3">{ready ? job.job_applications?.[0]?.count ?? 0 : "—"}</td>
              </tr>)}
            </ResponsiveTable>
          </div></>
        ) : <p className="muted text-sm">No listings yet.</p>}
        <Link className="button outline" href="/employer/jobs">Manage jobs</Link>
      </Panel>
    </div>
  </>;
}
