import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { resumeBucket, resumeFilename } from "@/lib/applicant/resume-storage";
import { ResumeSection } from "@/components/applicant/ResumeSection";
import { PageHeading, Panel, ResultState } from "@/components/shared/Workspace";
import { resumeUploadMaxBytes } from "@/lib/applicant/resume-validation";

export default async function Page() {
  const { user } = await requireRole("applicant");
  const client = await createClient();
  const [storage, skills] = await Promise.all([
    client.storage.from(resumeBucket).list(user.id, { search: resumeFilename }),
    client.from("applicant_skills").select("name").eq("applicant_id", user.id),
  ]);
  const hasResume = storage.data?.some(({ name }) => name === resumeFilename) ?? false;
  const analysisAvailable = Boolean(process.env.GEMINI_API_KEY?.trim());
  return <main className="wrap max-w-5xl py-7">
    <PageHeading title="AI resume analysis" description="Review skills, education, and work experience extracted from your PDF."
      actions={<Link href="/applicant/profile" className="button outline">View my profile</Link>} />
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4 lg:col-start-2 lg:row-start-1">
        {!analysisAvailable && <ResultState>AI analysis is temporarily unavailable. You can still manage your resume and apply for jobs.</ResultState>}
        <ResumeSection hasResume={hasResume} storageAvailable={!storage.error} uploadMaxBytes={resumeUploadMaxBytes}
          analysisAvailable={analysisAvailable} savedSkills={skills.data?.map(({ name }) => name) ?? []} />
      </div>
      <aside className="lg:col-start-1 lg:row-start-1"><Panel className="space-y-2">
        <h2 className="text-lg font-bold">Before you analyze</h2>
        <p className="muted text-sm">Use a fictional PDF for this AI workflow. Analysis sends it to Gemini only after you consent. Confirm each qualification before adding it to your profile.</p>
        <p className="muted text-sm">Your feedback is private. Employers see your resume only when you share it with them in a job application.</p>
      </Panel></aside>
    </div>
  </main>;
}
