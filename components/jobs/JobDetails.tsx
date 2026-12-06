import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentAccount } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { CompanyMark } from "@/components/jobs/CompanyMark";
import { CompatibilityBreakdown } from "@/components/jobs/CompatibilityBreakdown";
import { getMyCompatibility, type Compatibility } from "@/lib/jobs/compatibility";
import { RecruitmentDescription } from "@/components/jobs/RecruitmentDescription";
import { listingDate } from "@/lib/jobs/search";
import { getPublicJob } from "@/lib/jobs/public-detail";
import { jobPostingData } from "@/lib/seo";
import { JobAction } from "@/components/jobs/JobAction";
import { applyForJob } from "@/app/jobs/actions";
import { resumeBucket, resumeFilename } from "@/lib/applicant/resume-storage";
import { resumeScreeningMode } from "@/lib/jobs/screening-config";

async function getApplicationState(jobId: string, userId: string) {
  const client = await createClient();
  const existing = await client.from("job_applications").select("job_id").eq("job_id", jobId)
    .eq("applicant_id", userId).maybeSingle();
  if (existing.error || existing.data) return { applied: !!existing.data, applicationError: !!existing.error };
  const stored = await client.storage.from(resumeBucket).list(userId, { search: resumeFilename });
  return { hasResume: stored.data?.some(({ name }) => name === resumeFilename) ?? false, applicationError: !!stored.error };
}

export async function JobDetails({ id, preview }: { id: string; preview?: { score?: Compatibility; unavailable: boolean } }) {
  const result = await getPublicJob(id);
  if (!result) notFound();
  const { data: job, error } = result;
  if (error) return <p className="card" role="alert">The job could not be loaded.</p>;
  if (!job) {
    if (preview) return <p className="card" role="status">This listing is no longer available.</p>;
    notFound();
  }
  const account = await getCurrentAccount();
  const applicant = account.status === "active" && account.role === "applicant";
  const [{ score, unavailable }, application] = await Promise.all([
    preview ?? getMyCompatibility([id]).then(({ scores, unavailable }) => ({ score: scores[id], unavailable })),
    applicant ? getApplicationState(id, account.user.id) : null,
  ]);
  const { applied, hasResume, applicationError } = application ?? {};
  const screening = resumeScreeningMode();
  const structured = preview ? null : jobPostingData(job, "/jobs/" + id);

  return (
    <article className="card space-y-4 break-words">
      {structured && <script type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }} />}
      <div className="workspace-hero flex items-start gap-3">
        <CompanyMark jobId={id} showLogo={job.show_company_logo} />
        <div>
          {preview ? <h2 className="text-2xl font-semibold">{job.title}</h2> : <h1 className="text-2xl font-semibold">{job.title}</h1>}
          <p className="text-white">{job.company_name} · {job.location}</p>
        </div>
      </div>
      <div className="muted flex flex-wrap gap-3 text-sm">
        {job.employment_type && <span>{job.employment_type}</span>}
        {job.work_arrangement && <span>{job.work_arrangement}</span>}
        {job.published_at && <time dateTime={job.published_at}>Posted {listingDate(job.published_at)}</time>}
      </div>
      {job.salary_label && <p className="font-semibold">{job.salary_label}</p>}
      <RecruitmentDescription job={job} />
      {score && <CompatibilityBreakdown value={score} />}
      {unavailable && <p className="muted text-sm" role="status">Compatibility preview is temporarily unavailable.</p>}
      <h2 className="font-semibold">Required skills</h2>
      <ul className="flex flex-wrap gap-2">{(job.required_skills as string[]).map((skill) =>
        <li key={skill} className="max-w-full rounded-lg bg-blue-50 px-2 py-1">{skill}</li>)}</ul>
      {applicationError ? <p role="alert" className="text-red-800">Application eligibility could not be checked. Refresh to try again.</p> :
        applied ? <Link className="button outline" href="/applicant/applications">View application status</Link> :
        applicant && !account.onboardingComplete ? <Link className="button primary" href="/onboarding">Finish Applicant setup to apply</Link> :
        applicant && hasResume ? <JobAction action={applyForJob.bind(null, id, job.company_id)} label="Apply now" success="Application submitted.">
          <a className="inline-flex min-h-11 items-center underline" href="/applicant/resume?view=1" target="_blank" rel="noopener noreferrer">Preview profile resume</a>
          <label className="flex min-h-11 items-start gap-2">
            <input type="checkbox" name="consent" required className="mt-1 shrink-0" />
            <span>Share this PDF, my display name, and my email with {job.company_name}. This application keeps the submitted PDF if I replace my profile resume.</span>
          </label>
          {screening !== "disabled" && <><label className="flex min-h-11 items-start gap-2">
            <input type="checkbox" name="screen_resume" className="mt-1 shrink-0" />
            <span>{screening === "fictional" && "This PDF contains only fictional information. "}I agree to send my résumé to Google Gemini for screening and share the extracted qualifications with {job.company_name} (optional).</span>
          </label>
          <label className="flex min-h-11 items-start gap-2">
            <input type="checkbox" name="rank_resume" className="mt-1 shrink-0" />
            <span>If I authorized screening, use the extracted qualifications to score and rank this application (optional).</span>
          </label></>}
        </JobAction> : applicant ? <Link className="button primary" href="/applicant/profile#resume">Add a profile resume to apply</Link> :
          account.status !== "active" && <Link className="button primary" href="/login">Sign in to apply</Link>}
    </article>
  );
}
