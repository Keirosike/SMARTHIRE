import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getCurrentAccount } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { CompanyMark } from "@/components/jobs/CompanyMark";
import { CompatibilityBreakdown } from "@/components/jobs/CompatibilityBreakdown";
import { getMyCompatibility } from "@/lib/jobs/compatibility";
import { RecruitmentDescription } from "@/components/jobs/RecruitmentDescription";
import { PublicJobNavigation } from "@/components/jobs/PublicJobNavigation";
import { createPublicJobsClient, listingDate } from "@/lib/jobs/search";
import { JobAction } from "@/components/jobs/JobAction";
import { applyForJob } from "../actions";
import { resumeBucket, resumeFilename } from "@/lib/applicant/resume-storage";

async function getApplicationState(jobId: string, userId: string) {
  const client = await createClient();
  const existing = await client.from("job_applications").select("job_id").eq("job_id", jobId)
    .eq("applicant_id", userId).maybeSingle();
  if (existing.error || existing.data) return { applied: !!existing.data, applicationError: !!existing.error };
  const stored = await client.storage.from(resumeBucket).list(userId, { search: resumeFilename });
  return { hasResume: stored.data?.some(({ name }) => name === resumeFilename) ?? false, applicationError: !!stored.error };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: job, error } = await createPublicJobsClient().from("jobs").select("title, location, description, company_id, company_name, required_skills, published_at, employment_type, work_arrangement, salary_label, show_company_logo, responsibilities, required_qualifications, preferred_qualifications, education_requirements, experience_requirements, application_deadline")
    .eq("id", id).is("closed_at", null).not("published_at", "is", null).maybeSingle();
  if (error) return <main className="wrap py-8"><p role="alert">The job could not be loaded.</p></main>;
  if (!job) notFound();
  const account = await getCurrentAccount();
  const applicant = account.status === "active" && account.role === "applicant";
  const [{ scores, unavailable }, application] = await Promise.all([
    getMyCompatibility([id]),
    applicant ? getApplicationState(id, account.user.id) : null,
  ]);
  const { applied, hasResume, applicationError } = application ?? {};

  return <>
    <a className="skip" href="#main">Skip to content</a>
    <PublicJobNavigation />
    <main id="main" tabIndex={-1} className="wrap max-w-4xl space-y-4 py-7">
      <Link className="button outline" href="/jobs">Back to jobs</Link>
      <article className="card space-y-4 break-words">
        <div className="flex items-start gap-3">
          <CompanyMark jobId={id} showLogo={job.show_company_logo} />
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">{job.title}</h1>
            <p className="muted">{job.company_name} · {job.location}</p>
          </div>
        </div>
        <div className="muted flex flex-wrap gap-3 text-sm">
          {job.employment_type && <span>{job.employment_type}</span>}
          {job.work_arrangement && <span>{job.work_arrangement}</span>}
          {job.published_at && <time dateTime={job.published_at}>Posted {listingDate(job.published_at)}</time>}
        </div>
        {job.salary_label && <p className="font-semibold">{job.salary_label}</p>}
        <RecruitmentDescription job={job} />
        {scores[id] && <CompatibilityBreakdown value={scores[id]} />}
        {unavailable && <p className="muted text-sm" role="status">Compatibility preview is temporarily unavailable.</p>}
        <h2 className="font-semibold">Required skills</h2>
        <ul className="flex flex-wrap gap-2">{(job.required_skills as string[]).map((skill) =>
          <li key={skill} className="max-w-full rounded-lg bg-blue-50 px-2 py-1">{skill}</li>)}</ul>
        {applicationError ? <p role="alert" className="text-red-800">Application eligibility could not be checked. Refresh to try again.</p> :
          applied ? <Link className="button outline" href="/applicant/applications">View application status</Link> :
          applicant && hasResume ? <JobAction action={applyForJob.bind(null, id, job.company_id)} label="Apply now" success="Application submitted.">
            <a className="inline-flex min-h-11 items-center underline" href="/applicant/resume?view=1" target="_blank" rel="noopener noreferrer">Preview profile resume</a>
            <label className="flex min-h-11 items-start gap-2">
              <input type="checkbox" name="consent" required className="mt-1 shrink-0" />
              <span>Share my current profile resume, display name, email, and matching skills with {job.company_name}. Replacing or removing my profile resume also changes what this employer can view.</span>
            </label>
            <label className="flex min-h-11 items-start gap-2">
              <input type="checkbox" name="share_qualifications" className="mt-1 shrink-0" />
              <span>Also share my professional headline, saved skills, education, work experience, and compatibility breakdown with {job.company_name} for this application (optional).</span>
            </label>
          </JobAction> : applicant ? <Link className="button primary" href="/applicant/profile#resume">Add a profile resume to apply</Link> :
            account.status !== "active" && <Link className="button primary" href="/login">Sign in to apply</Link>}
      </article>
    </main>
  </>;
}
