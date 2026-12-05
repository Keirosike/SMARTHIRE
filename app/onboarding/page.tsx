import Link from "next/link";
import { redirect } from "next/navigation";
import { EntrySection } from "@/components/applicant/EntrySection";
import { PersonalInformationForm } from "@/components/applicant/PersonalInformationForm";
import { ProfileNavigation, type ProfileSection } from "@/components/applicant/ProfileNavigation";
import { ResumeSection } from "@/components/applicant/ResumeSection";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { JobAction } from "@/components/jobs/JobAction";
import { Logo } from "@/components/shared/Logo";
import { PageHeading, ResultState } from "@/components/shared/Workspace";
import { requireRole } from "@/lib/auth/session";
import { displayName } from "@/lib/auth/validation";
import { profileCompletion } from "@/lib/applicant/profile";
import { resumeUploadMaxBytes } from "@/lib/applicant/resume-validation";
import { getApplicantWorkspace } from "@/lib/applicant/workspace";
import { finishApplicantOnboarding, reviewEducation } from "./actions";

export default async function Page() {
  const account = await requireRole("applicant");
  if (account.onboardingComplete) redirect("/applicant");
  const { user, profile, details, education, experience, skills, storage, hasResume, failed } = await getApplicantWorkspace();
  const person = details.data;
  const metadata = user.user_metadata;
  const prefills = [metadata.display_name, metadata.full_name, metadata.name].map((value) => displayName.safeParse(value));
  const name = profile.data?.display_name || prefills.find((value) => value.success)?.data;
  const values = { display_name: name, headline: person?.headline, location: person?.location, phone: person?.phone, summary: person?.summary };
  const reviewedEducation = account.educationReviewed || !!education.data?.length;
  const sections: ProfileSection[] = [
    { id: "personal", title: "Personal information", complete: !!(profile.data?.display_name && person?.headline && person.location), content:
      <section id="personal" className="card space-y-3"><h2 className="text-xl font-bold">Personal information</h2>
        <PersonalInformationForm values={values} email={user.email} />
      </section> },
    { id: "education", title: "Education", complete: reviewedEducation, optional: true, content:
      <div className="space-y-3">
        <EntrySection kind="education" entries={education.data ?? []} />
        {!reviewedEducation && <JobAction action={reviewEducation} label="Skip education and continue" success="Education skipped." />}
      </div> },
    { id: "skills", title: "Skills", complete: !!skills.data?.length,
      content: <EntrySection kind="skills" entries={skills.data ?? []} /> },
    { id: "experience", title: "Work experience", complete: !!(experience.data?.length || person?.no_work_experience),
      content: <EntrySection kind="experience" entries={experience.data ?? []} noWorkExperience={person?.no_work_experience} onboarding /> },
    { id: "resume", title: "Resume", complete: hasResume,
      content: <ResumeSection hasResume={hasResume} storageAvailable={!storage.error} uploadMaxBytes={resumeUploadMaxBytes} /> },
    { id: "review", title: "Review and finish", complete: false, content:
      <section id="review" className="card min-w-0 space-y-4 break-words">
        <h2 className="text-xl font-bold">Review and finish</h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="font-semibold">Name</dt><dd>{name}</dd></div>
          <div><dt className="font-semibold">Verified email</dt><dd>{user.email}</dd></div>
          <div><dt className="font-semibold">Professional headline</dt><dd>{person?.headline}</dd></div>
          <div><dt className="font-semibold">Location</dt><dd>{person?.location}</dd></div>
          {person?.phone && <div><dt className="font-semibold">Phone</dt><dd>{person.phone}</dd></div>}
          {person?.summary && <div className="sm:col-span-2"><dt className="font-semibold">Summary</dt><dd className="whitespace-pre-wrap">{person.summary}</dd></div>}
          <div><dt className="font-semibold">Education</dt><dd>{education.data?.length ? <ul className="space-y-2">
            {education.data.map((row) => <li key={row.id}>
              <p>{[row.credential, row.institution, row.field_of_study].filter(Boolean).join(" · ")}</p>
              <p className="muted">{row.start_date} to {row.end_date || "Present"}</p>
            </li>)}
          </ul> : "Skipped"}</dd></div>
          <div><dt className="font-semibold">Skills</dt><dd>{skills.data?.map(({ name }) => name).join(", ")}</dd></div>
          <div><dt className="font-semibold">Work experience</dt><dd>{experience.data?.length ? <ul className="space-y-2">
            {experience.data.map((row) => <li key={row.id}>
              <p>{[row.job_title, row.employer].join(" · ")}</p>
              <p className="muted">{row.start_date} to {row.end_date || "Present"}</p>
              {row.description && <p className="whitespace-pre-wrap">{row.description}</p>}
            </li>)}
          </ul> : "No work experience yet"}</dd></div>
          <div><dt className="font-semibold">Resume</dt><dd><a className="inline-flex min-h-11 items-center text-blue-800 underline" href="/applicant/resume?view=1" target="_blank" rel="noopener noreferrer">Preview uploaded PDF</a></dd></div>
        </dl>
        <JobAction action={finishApplicantOnboarding} label="Finish setup" success="Setup complete." />
      </section> },
  ];

  return <div className="role-workspace min-h-screen">
    <header className="border-b border-hire-line bg-white"><div className="wrap flex min-h-16 flex-wrap items-center justify-between gap-2 py-2"><Logo /><SignOutForm /></div></header>
    <main className="wrap max-w-6xl space-y-5 py-6">
      <PageHeading title="Set up your Applicant profile" description="Save each step to continue. You can come back anytime." />
      {failed ? <ResultState error>Your profile could not be loaded. Refresh to try again.</ResultState> :
        <ProfileNavigation sections={sections} completion={storage.error ? null : profileCompletion(sections.map(({ complete }) => complete))} />}
      <p className="text-sm"><Link className="inline-flex min-h-11 items-center text-blue-800 underline" href="/applicant/applications">View previous applications</Link></p>
    </main>
  </div>;
}
