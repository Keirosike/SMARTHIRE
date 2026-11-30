import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getEmployerCompany } from "@/lib/employer/server";
import { ProfileForm, type ProfileField } from "@/components/applicant/ProfileForm";
import { JobAction } from "@/components/jobs/JobAction";
import { closeJob, publishJob, reviewApplication } from "@/app/jobs/actions";

const fields: ProfileField[] = [
  { name: "title", label: "Job title", required: true, maxLength: 160 },
  { name: "location", label: "Location", required: true, maxLength: 160 },
  { name: "description", label: "Job description", type: "textarea", required: true, maxLength: 6000 },
  { name: "skills", label: "Required skills (comma-separated)", required: true, maxLength: 1000 },
];

type Application = {
  applicant_id: string;
  applicant_name: string;
  contact_email: string;
  matched_skills: string[];
  required_skill_count: number;
  status: string;
  submitted_at: string;
};
type Listing = { id: string; title: string; closed_at: string | null; job_applications: Application[] };

export default async function Page() {
  const { user } = await requireRole("employer");
  const client = await createClient();
  const { company, error } = await getEmployerCompany(client, user.id);
  const owner = company?.owner_profile_id === user.id;
  const jobs = owner ? await client.from("jobs")
    .select("id, title, closed_at, job_applications(applicant_id, applicant_name, contact_email, matched_skills, required_skill_count, status, submitted_at)")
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
            <h2 className="text-xl font-bold">Publish a job</h2>
            <p>Publishing requires a complete, verified company profile.</p>
            <ProfileForm action={publishJob} fields={fields} label="Publish job" clearOnSave />
          </section>
          <section className="space-y-3">
            <h2 className="text-xl font-bold">Company listings</h2>
            {!jobs?.data?.length && <p>No jobs published.</p>}
            {jobs?.data?.map((job) => <article key={job.id} className="card min-w-0 space-y-4 break-words">
              <h3 className="text-lg font-bold">{job.title}</h3>
              {job.closed_at ? <p>Closed</p> : <div className="flex flex-wrap gap-2">
                <Link className="button primary" href={"/jobs/" + job.id}>View published job</Link>
                <JobAction action={closeJob.bind(null, job.id)} label="Close listing" success="Listing closed." />
              </div>}
              <div>
                <h4 className="font-bold">Applications</h4>
                <p className="text-sm">Sorted by the number of required skills applicants listed on their profile.</p>
              </div>
              {!job.job_applications.length && <p>No applications yet.</p>}
              <ul className="divide-y divide-slate-200">
                {job.job_applications.toSorted((a, b) => b.matched_skills.length - a.matched_skills.length ||
                  a.submitted_at.localeCompare(b.submitted_at)).map((candidate) => (
                  <li key={candidate.applicant_id} className="grid min-w-0 gap-3 py-4 sm:grid-cols-2">
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <h5 className="font-semibold">{candidate.applicant_name}</h5>
                      <a className="underline" href={"mailto:" + candidate.contact_email}>{candidate.contact_email}</a>
                      <p>Skill match: {candidate.matched_skills.length} of {candidate.required_skill_count}</p>
                      {candidate.matched_skills.length > 0 && <p>{candidate.matched_skills.join(", ")}</p>}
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
            </article>)}
          </section>
        </>
      )}
    </main>
  );
}
