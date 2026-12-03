import Link from "next/link";
import { EntrySection } from "@/components/applicant/EntrySection";
import { PersonalInformationForm } from "@/components/applicant/PersonalInformationForm";
import { ResumeSection } from "@/components/applicant/ResumeSection";
import { getApplicantWorkspace } from "@/lib/applicant/workspace";
import { PageHeading, Panel, ResultState, WorkspaceSidebar } from "@/components/shared/Workspace";
import { resumeUploadMaxBytes } from "@/lib/applicant/resume-validation";

export default async function Page() {
  const { user, profile, details, education, experience, skills, storage, hasResume, failed } = await getApplicantWorkspace();
  const person = details.data;
  const name = profile.data?.display_name || "My profile";
  const sections = [["personal", "Personal information"], ["skills", "Skills"], ["education", "Education"], ["experience", "Work experience"], ["resume", "Resume"]];
  return <main className="wrap max-w-6xl py-7">
    <PageHeading title="My profile" actions={<Link href="/applicant/profile/setup" className="button outline">Guided setup</Link>} />
    {failed ? <ResultState error>Your profile could not be loaded. Refresh the page to try again.</ResultState> :
      <div className="grid items-start gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <WorkspaceSidebar label="Profile navigation" sticky>
          <Panel><nav aria-label="Profile sections" className="flex flex-wrap gap-1 lg:grid">
            {sections.map(([id, label]) => <a key={id} href={"#" + id} className="flex min-h-11 items-center rounded-md px-2 text-sm font-semibold text-blue-900 hover:bg-blue-50">{label}</a>)}
          </nav></Panel>
        </WorkspaceSidebar>
        <div className="space-y-4">
          <section id="personal" aria-labelledby="personal-heading">
            <Panel className="space-y-3 border-t-4 border-t-blue-700">
              <h2 id="personal-heading" className="text-xl font-bold">{name}</h2>
              {person?.headline && <p className="font-semibold">{person.headline}</p>}
              {person?.location && <p className="muted text-sm">{person.location}</p>}
              {person?.summary && <p className="whitespace-pre-wrap">{person.summary}</p>}
              <details>
                <summary className="button outline cursor-pointer list-none">Edit personal information</summary>
                <div className="mt-4">
                  <PersonalInformationForm email={user.email}
                    values={{ display_name: profile.data?.display_name, headline: person?.headline, location: person?.location,
                      phone: person?.phone, summary: person?.summary }} />
                </div>
              </details>
            </Panel>
          </section>
          <EntrySection kind="skills" entries={skills.data ?? []} compact />
          <EntrySection kind="education" entries={education.data ?? []} compact />
          <EntrySection kind="experience" entries={experience.data ?? []} noWorkExperience={person?.no_work_experience} compact />
          <ResumeSection hasResume={hasResume} storageAvailable={!storage.error} uploadMaxBytes={resumeUploadMaxBytes} />
          <Link className="button outline" href="/applicant/resume-analysis">Open AI resume analysis</Link>
        </div>
      </div>}
  </main>;
}
