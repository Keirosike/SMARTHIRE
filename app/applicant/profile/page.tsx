import Link from "next/link";
import { EntrySection } from "@/components/applicant/EntrySection";
import { PersonalInformationForm } from "@/components/applicant/PersonalInformationForm";
import { ResumeSection } from "@/components/applicant/ResumeSection";
import { getApplicantWorkspace } from "@/lib/applicant/workspace";
import { PageHeading, Panel, ResultState, WorkspaceSidebar } from "@/components/shared/Workspace";
import { resumeUploadMaxBytes } from "@/lib/applicant/resume-validation";
import { ProfileIdentity } from "@/components/shared/ProfileIdentity";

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
            <div className="rounded-lg border border-hire-line bg-white">
              <ProfileIdentity name={name} headline={person?.headline} location={person?.location} headingId="personal-heading" />
              <details className="px-4 pb-4">
                <summary className="button outline cursor-pointer list-none">Edit personal information</summary>
                <div className="mt-4">
                  <PersonalInformationForm email={user.email}
                    values={{ display_name: profile.data?.display_name, headline: person?.headline, location: person?.location,
                      phone: person?.phone, summary: person?.summary }} />
                </div>
              </details>
            </div>
          </section>
          <section aria-labelledby="about-heading">
            <Panel>
              <h2 id="about-heading">About</h2>
              <p className="muted whitespace-pre-wrap">{person?.summary || "Add a summary in personal information to introduce yourself."}</p>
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
