import Link from "next/link";
import { EntrySection } from "@/components/applicant/EntrySection";
import { PersonalInformationForm } from "@/components/applicant/PersonalInformationForm";
import { ProfileNavigation, type ProfileSection } from "@/components/applicant/ProfileNavigation";
import { ResumeSection } from "@/components/applicant/ResumeSection";
import { PageHeading, ResultState } from "@/components/shared/Workspace";
import { profileCompletion } from "@/lib/applicant/profile";
import { getApplicantWorkspace } from "@/lib/applicant/workspace";
import { resumeUploadMaxBytes } from "@/lib/applicant/resume-validation";
import { requireOnboardedApplicant } from "@/lib/auth/session";

export default async function Page() {
  await requireOnboardedApplicant();
  const { user, profile, details, education, experience, skills, storage, hasResume, failed } = await getApplicantWorkspace();
  const person = details.data;
  const name = profile.data?.display_name;
  const sections: ProfileSection[] = [
    { id: "personal", title: "Personal information", complete: !!(name && person?.headline && person?.location), content:
      <section className="card space-y-3" id="personal">
        <h2 className="text-xl font-bold">Personal information</h2>
        <PersonalInformationForm email={user.email}
          values={{ display_name: name, headline: person?.headline, location: person?.location, phone: person?.phone, summary: person?.summary }} />
      </section>,
    },
    { id: "education", title: "Education", complete: true,
      content: <EntrySection kind="education" entries={education.data ?? []} /> },
    { id: "experience", title: "Work experience", complete: !!(experience.data?.length || person?.no_work_experience),
      content: <EntrySection kind="experience" entries={experience.data ?? []} noWorkExperience={person?.no_work_experience} /> },
    { id: "skills", title: "Skills", complete: !!skills.data?.length,
      content: <EntrySection kind="skills" entries={skills.data ?? []} /> },
    { id: "resume", title: "Resume", complete: hasResume,
      content: <ResumeSection hasResume={hasResume} storageAvailable={!storage.error} uploadMaxBytes={resumeUploadMaxBytes} /> },
  ];

  return <main className="wrap max-w-6xl py-7">
    <PageHeading title="Guided profile setup" description="Complete your profile one step at a time."
      actions={<Link href="/applicant/profile" className="button outline">Back to profile</Link>} />
    {failed ? <ResultState error>Your profile could not be loaded.</ResultState> :
      <ProfileNavigation sections={sections} completion={storage.error ? null : profileCompletion(sections.map(({ id, complete }) => id === "education" ? !!education.data?.length : complete))} />}
  </main>;
}
