import Link from "next/link";
import { getApplicantWorkspace } from "@/lib/applicant/workspace";
import { ResumeSection } from "@/components/applicant/ResumeSection";
import { PageHeading, Panel, ResultState } from "@/components/shared/Workspace";
import { resumeUploadMaxBytes } from "@/lib/applicant/resume-validation";

export default async function Page() {
  const { storage, skills, hasResume } = await getApplicantWorkspace();
  const analysisAvailable = Boolean(process.env.GEMINI_API_KEY?.trim());
  return <main className="wrap max-w-5xl py-7">
    <PageHeading title="AI resume analysis" description="Review skills found in your PDF and get feedback on how to present your qualifications."
      actions={<Link href="/applicant/profile#skills" className="button outline">View profile skills</Link>} />
    <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,17rem)]">
      <div className="space-y-4">
        {!analysisAvailable && <ResultState>AI analysis is temporarily unavailable. You can still manage your resume and apply for jobs.</ResultState>}
        <ResumeSection hasResume={hasResume} storageAvailable={!storage.error} uploadMaxBytes={resumeUploadMaxBytes}
          analysisAvailable={analysisAvailable} savedSkills={skills.data?.map(({ name }) => name) ?? []} />
      </div>
      <aside><Panel className="space-y-2">
        <h2 className="text-lg font-bold">Before you analyze</h2>
        <p className="muted text-sm">Use a fictional PDF for this AI workflow. Analysis sends it to Gemini only after you consent. Review the suggested skills before adding them to your profile.</p>
        <p className="muted text-sm">Your feedback is private. Employers see your resume only when you share it with them in a job application.</p>
      </Panel></aside>
    </div>
  </main>;
}
