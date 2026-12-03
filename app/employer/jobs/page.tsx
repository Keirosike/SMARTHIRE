import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getEmployerCompany } from "@/lib/employer/server";
import { ProfileForm, type ProfileField } from "@/components/applicant/ProfileForm";
import { JobAction } from "@/components/jobs/JobAction";
import { closeJob, publishDraft, reviewApplication, saveJobDraft } from "@/app/jobs/actions";

import { employmentTypes, workArrangements } from "@/lib/jobs/metadata";

const fields: ProfileField[] = [
  { name: "employment_type", label: "Employment type", options: employmentTypes },
  { name: "work_arrangement", label: "Work arrangement", options: workArrangements },
  { name: "salary_label", label: "Salary or range with period", maxLength: 120 },
  { name: "show_company_logo", label: "Public listing logo (uses your current company logo)", options: ["Keep private", "Show on this listing"] },
  { name: "title", label: "Job title", required: true, maxLength: 160 },
  { name: "location", label: "Location", required: true, maxLength: 160 },
  { name: "description", label: "Job description", type: "textarea", required: true, maxLength: 6000 },
  { name: "skills", label: "Required skills (comma-separated)", required: true, maxLength: 1000 },
];

type Application = {
  applicant_id: string;
  applicant_name: string;
  contact_email: string;
  share_profile_resume: boolean;
  matched_skills: string[];
  required_skill_count: number;
  status: string;
  submitted_at: string;
};
type Listing = { employment_type: string | null; work_arrangement: string | null; salary_label: string | null; show_company_logo: boolean; id: string; title: string; location: string; description: string; required_skills: string[]; published_at: string | null; closed_at: string | null; job_applications: Application[] };

export default async function Page() {
  const { user } = await requireRole("employer");
  const client = await createClient();
  const { company, error } = await getEmployerCompany(client, user.id);
  const owner = company?.owner_profile_id === user.id;
  const readiness = owner ? await client.rpc("company_can_publish", { target: company.id }) : null;
  const canPublish = readiness?.data === true;
  const jobs = owner ? await client.from("jobs")
    .select("id, title, location, description, required_skills, published_at, closed_at, employment_type, work_arrangement, salary_label, show_company_logo, job_applications(applicant_id, applicant_name, contact_email, share_profile_resume, matched_skills, required_skill_count, status, submitted_at)")
    .eq("company_id", company.id).order("published_at", { ascending: false }).returns<Listing[]>() : null;
  return (
    <main className="wrap space-y-5 py-8">
      <Link className="button outline" href="/employer">Employer Dashboard</Link>
      <h1 className="text-3xl font-bold">Manage jobs</h1>
      {error || jobs?.error ? <p role="alert">Company jobs could not be loaded.</p> : !owner ? (
        <p>Only company owners can manage jobs. <Link className="underline" href="/employer">Open company onboarding</Link>.</p>
      ) : (
        <>
          <section className="card space-y-3">
            <h2 className="text-xl font-bold">Create a job draft</h2>
            {canPublish ? <ProfileForm action={saveJobDraft.bind(null, null)} fields={fields} label="Save new draft" clearOnSave /> :
              <p><Link className="underline" href="/employer">Complete your company profile</Link> to create and publish jobs.</p>}
          </section>
          <section className="space-y-3">
            <h2 className="text-xl font-bold">Company listings</h2>
            {!jobs?.data?.length && <p>No jobs or drafts yet.</p>}
            {jobs?.data?.map((job) => <article key={job.id} className="card min-w-0 space-y-4 break-words">
              <h3 className="text-lg font-bold">{job.title}</h3>
              {!job.published_at ? <>
                <p>Draft</p>
                {canPublish && <ProfileForm action={saveJobDraft.bind(null, job.id)} fields={fields}
                  values={{ title: job.title, location: job.location, description: job.description, skills: job.required_skills.join(", "),
                    employment_type: job.employment_type, work_arrangement: job.work_arrangement, salary_label: job.salary_label,
                    show_company_logo: job.show_company_logo ? "Show on this listing" : "Keep private" }}
                  label="Save draft changes" />}
                {canPublish && <JobAction action={publishDraft.bind(null, job.id)} label="Publish job" success="Job published." />}
              </> : job.closed_at ? <p>Closed</p> : <div className="flex flex-wrap gap-2">
                {canPublish && <Link className="button primary" href={"/jobs/" + job.id}>View published job</Link>}
                <JobAction action={closeJob.bind(null, job.id)} label="Close listing" success="Listing closed." />
              </div>}
              {job.published_at && canPublish && <>
              <div>
                <h4 className="font-bold">Applications</h4>
                <p className="text-sm">Ranked by required skills matched at application time, including common equivalents such as Excel and Microsoft Excel. Earlier applications appear first when scores tie.</p>
              </div>
              {!job.job_applications.length && <p>No applications yet.</p>}
              <ul className="divide-y divide-slate-200">
                {job.job_applications.toSorted((a, b) => b.matched_skills.length - a.matched_skills.length ||
                  a.submitted_at.localeCompare(b.submitted_at)).map((candidate) => (
                  <li key={candidate.applicant_id} className="grid min-w-0 gap-3 py-4 sm:grid-cols-2">
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <h5 className="font-semibold">{candidate.applicant_name}</h5>
                      <a className="underline" href={"mailto:" + candidate.contact_email}>{candidate.contact_email}</a>
                      {candidate.share_profile_resume && <a className="flex min-h-11 items-center underline"
                        href={`/employer/jobs/${job.id}/resumes/${candidate.applicant_id}`}
                        target="_blank" rel="noopener noreferrer">View shared profile resume</a>}
                      <p>Skill match: {candidate.matched_skills.length} of {candidate.required_skill_count}</p>
                      {candidate.matched_skills.length > 0 && <p>Matched: {candidate.matched_skills.join(", ")}</p>}
                      {job.required_skills.some((skill) => !candidate.matched_skills.includes(skill)) &&
                        <p>Not matched: {job.required_skills.filter((skill) => !candidate.matched_skills.includes(skill)).join(", ")}</p>}
                    </div>
                    <JobAction key={candidate.status}
                      action={reviewApplication.bind(null, job.id, candidate.applicant_id)} label="Save status" success="Status saved.">
                      <label className="grid min-w-0 gap-1 text-sm font-semibold">Application status
                        <select name="status" defaultValue={candidate.status} className="min-h-11 rounded-lg border border-slate-300 px-2">
                          <option value="submitted">Submitted</option>
                          <option value="shortlisted">Shortlisted</option>
                          <option value="declined">Declined</option>
                        </select>
                      </label>
                    </JobAction>
                  </li>
                ))}
              </ul>
              </>}
            </article>)}
          </section>
        </>
      )}
    </main>
  );
}
