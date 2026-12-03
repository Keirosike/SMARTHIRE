import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getCurrentAccount } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { JobAction } from "@/components/jobs/JobAction";
import { applyForJob } from "../actions";
import { resumeBucket, resumeFilename } from "@/lib/applicant/resume-storage";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const client = await createClient();
  const { data: job, error } = await client.from("jobs").select("title, location, description, company_id, company_name, required_skills")
    .eq("id", id).is("closed_at", null).not("published_at", "is", null).maybeSingle();
  if (error) return <main className="wrap py-8"><p role="alert">The job could not be loaded.</p></main>;
  if (!job) notFound();
  const account = await getCurrentAccount();
  const applicant = account.status === "active" && account.role === "applicant";
  const existing = applicant ? await client.from("job_applications").select("job_id").eq("job_id", id)
    .eq("applicant_id", account.user.id).maybeSingle() : null;
  const stored = applicant && !existing?.data
    ? await client.storage.from(resumeBucket).list(account.user.id, { search: resumeFilename }) : null;
  const hasResume = stored?.data?.some(({ name }) => name === resumeFilename);

  return (
    <main className="wrap max-w-3xl space-y-4 py-8">
      <Link className="button outline" href="/jobs">Back to jobs</Link>
      <article className="card space-y-4 break-words">
        <h1 className="text-2xl font-bold sm:text-3xl">{job.title}</h1>
        <p className="muted">{job.company_name} · {job.location}</p>
        <p className="whitespace-pre-wrap">{job.description}</p>
        <h2 className="font-semibold">Required skills</h2>
        <ul className="flex flex-wrap gap-2">{(job.required_skills as string[]).map((skill) =>
          <li key={skill} className="max-w-full rounded-lg bg-blue-50 px-2 py-1">{skill}</li>)}</ul>
        {existing?.data ? <Link className="button outline" href="/applicant/applications">View application status</Link> :
          applicant && hasResume ? <JobAction action={applyForJob.bind(null, id, job.company_id)} label="Apply now" success="Application submitted.">
            <a className="inline-flex min-h-11 items-center underline" href="/applicant/resume?view=1" target="_blank" rel="noopener noreferrer">Preview profile resume</a>
            <label className="flex min-h-11 items-start gap-2">
              <input type="checkbox" name="consent" required className="mt-1 shrink-0" />
              <span>Share my current profile resume, display name, email, and matching skills with {job.company_name}. Replacing or removing my profile resume also changes what this employer can view.</span>
            </label>
          </JobAction> : applicant ? <Link className="button primary" href="/applicant#resume">Add a profile resume to apply</Link> :
            account.status !== "active" && <Link className="button primary" href="/login">Sign in to apply</Link>}
      </article>
    </main>
  );
}
