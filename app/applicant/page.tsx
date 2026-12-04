import Link from "next/link";
import { LegacyProfileLink } from "@/components/applicant/LegacyProfileLink";
import { getApplicantWorkspace } from "@/lib/applicant/workspace";
import { profileCompletion } from "@/lib/applicant/profile";
import { getOpenJobs } from "@/lib/jobs/search";
import { ProfileIdentity } from "@/components/shared/ProfileIdentity";
import { getMyCompatibility } from "@/lib/jobs/compatibility";
import { JobSearch } from "@/components/jobs/JobSearch";
import { ListingCard } from "@/components/jobs/ListingCard";
import { ApplicationStatus, PageHeading, Panel, ResultState, WorkspaceSidebar } from "@/components/shared/Workspace";

export default async function Page() {
  const { client, user, profile, details, education, experience, skills, storage, hasResume, failed } = await getApplicantWorkspace();
  const [recent, counts, jobs] = await Promise.all([
    client.from("job_applications").select("job_id, job_title, company_name, status, submitted_at")
      .eq("applicant_id", user.id).order("submitted_at", { ascending: false }).limit(4),
    Promise.all(["submitted", "shortlisted", "declined"].map((status) => client.from("job_applications")
      .select("job_id", { count: "exact", head: true }).eq("applicant_id", user.id).eq("status", status))),
    getOpenJobs({}, 3),
  ]);
  const { scores } = await getMyCompatibility(jobs.data.map(({ id }) => id));
  const completion = profileCompletion([
    !!(profile.data?.display_name && details.data?.headline && details.data?.location), !!education.data?.length,
    !!(experience.data?.length || details.data?.no_work_experience), !!skills.data?.length, hasResume,
  ]);

  return <main className="wrap !max-w-[1200px] py-7">
    <LegacyProfileLink />
    <PageHeading title="Applicant dashboard" description="Manage your profile, find opportunities, and track applications."
      actions={<Link className="button primary" href="/jobs">Find jobs</Link>} />
    <Panel className="mb-6"><JobSearch /></Panel>
    <div className="grid items-start gap-5 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-7">
      <WorkspaceSidebar label="Profile overview">
        <div className="rounded-lg border border-hire-line bg-white">
          <ProfileIdentity name={profile.data?.display_name || "My profile"} headline={details.data?.headline} location={details.data?.location} />
          <div className="space-y-3 px-4 pb-4">
            {failed || storage.error ? <p role="status" className="muted text-sm">Profile completion is unavailable.</p> :
              <label className="grid gap-1 text-sm font-semibold">Profile completion · {completion}%
                <progress className="workspace-progress" max={100} value={completion} />
              </label>}
            <Link className="button outline w-full" href="/applicant/profile">Open profile</Link>
          </div>
        </div>
        <Panel className="space-y-3">
          <h2 className="text-lg font-bold">Resume</h2>
          <p className="muted text-sm">{storage.error ? "Resume status unavailable" : hasResume ? "PDF saved to your profile" : "No resume uploaded yet"}</p>
          <div className="grid gap-2">
            <Link className="button outline" href="/applicant/profile#resume">Manage resume</Link>
            <Link className="button outline" href="/applicant/resume-analysis">Analyze resume</Link>
          </div>
        </Panel>
      </WorkspaceSidebar>
      <div className="min-w-0 space-y-4">
        <section className="space-y-3" aria-labelledby="recent-opportunities">
          <h2 id="recent-opportunities" className="text-xl font-bold">Recent job opportunities</h2>
          {jobs.error ? <ResultState error>Job opportunities could not be loaded.</ResultState> :
            jobs.data.length ? <div className="role-grid">{jobs.data.map((job) => <ListingCard key={job.id} job={job} workspace percentage={scores[job.id]?.breakdown.length ? scores[job.id].score : undefined} />)}</div> :
              <ResultState>No open listings yet.</ResultState>}
        </section>
        <section aria-labelledby="application-overview">
          <Panel className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="application-overview" className="text-lg font-bold">Applications</h2>
              <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-blue-800 underline" href="/applicant/applications">View all applications</Link>
            </div>
            <dl className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-4 text-sm">
              {["Submitted", "Shortlisted", "Declined"].map((label, i) => <div key={label} className="min-w-0 rounded-md bg-slate-50 p-2">
                <dt className="muted">{label}</dt><dd className="text-xl font-bold">{counts[i].count ?? "—"}</dd>
              </div>)}
            </dl>
            {recent.error ? <p role="alert">Recent applications could not be loaded.</p> : !recent.data?.length ? <p className="muted text-sm">Your recent applications will appear here.</p> :
              <ul className="divide-y divide-slate-200">{recent.data.map((item) => <li key={item.job_id} className="flex flex-wrap justify-between gap-2 py-2">
                <div><strong>{item.job_title}</strong><p className="muted text-sm">{item.company_name}</p></div>
                <div><ApplicationStatus status={item.status} /></div>
              </li>)}</ul>}
          </Panel>
        </section>
      </div>
    </div>
  </main>;
}
