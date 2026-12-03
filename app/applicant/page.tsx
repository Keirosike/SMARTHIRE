import Link from "next/link";
import { savePersonal } from "./actions";
import { EntrySection } from "@/components/applicant/EntrySection";
import { ProfileForm, type ProfileField } from "@/components/applicant/ProfileForm";
import { ProfileNavigation, type ProfileSection } from "@/components/applicant/ProfileNavigation";
import { ResumeSection } from "@/components/applicant/ResumeSection";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { profileCompletion } from "@/lib/applicant/profile";
import { resumeBucket, resumeFilename } from "@/lib/applicant/resume-storage";
import { resumeUploadMaxBytes } from "@/lib/applicant/resume-validation";

const personalFields: ProfileField[] = [
  { name: "display_name", label: "Display name", required: true, maxLength: 120 },
  { name: "headline", label: "Professional headline", required: true, maxLength: 120 },
  { name: "location", label: "City or region", required: true, maxLength: 120 },
  { name: "phone", label: "Phone number", type: "tel", maxLength: 40 },
  { name: "summary", label: "Professional summary", type: "textarea", maxLength: 2000 },
];

export default async function Page() {
  const { user } = await requireRole("applicant");
  const client = await createClient();
  const [profile, details, education, experience, skills, storage] = await Promise.all([
    client.from("profiles").select("display_name").eq("id", user.id).single(),
    client.from("applicant_details").select("headline, location, phone, summary, no_work_experience").eq("applicant_id", user.id).maybeSingle(),
    client.from("applicant_education").select("id, institution, credential, field_of_study, start_date, end_date")
      .eq("applicant_id", user.id).order("start_date", { ascending: false }),
    client.from("applicant_experience").select("id, employer, job_title, description, start_date, end_date")
      .eq("applicant_id", user.id).order("start_date", { ascending: false }),
    client.from("applicant_skills").select("id, name").eq("applicant_id", user.id).order("name"),
    client.storage.from(resumeBucket).list(user.id, { search: resumeFilename }),
  ]);
  const hasResume = storage.data?.some(({ name }) => name === resumeFilename) ?? false;
  const name = profile.data?.display_name;
  const failed = [profile, details, education, experience, skills].some(({ error }) => error);
  const sections: ProfileSection[] = [
    {
      id: "personal", title: "Personal information", complete: !!(name && details.data?.headline && details.data?.location),
      content: (
        <section className="card space-y-4" id="personal" aria-labelledby="personal-heading">
          <h2 id="personal-heading" className="text-xl font-bold">Personal information</h2>
          <div className="break-words text-sm">
            <span className="font-semibold">Sign-in email</span>
            <div className="muted">{user.email}</div>
          </div>
          <ProfileForm action={savePersonal} fields={personalFields}
            values={{ display_name: name, headline: details.data?.headline, location: details.data?.location,
              phone: details.data?.phone, summary: details.data?.summary }} label="Save personal information" />
        </section>
      ),
    },
    { id: "education", title: "Education", complete: !!education.data?.length,
      content: <EntrySection kind="education" entries={education.data ?? []} /> },
    { id: "experience", title: "Work experience", complete: !!(experience.data?.length || details.data?.no_work_experience),
      content: <EntrySection kind="experience" entries={experience.data ?? []} noWorkExperience={details.data?.no_work_experience} /> },
    { id: "skills", title: "Skills", complete: !!skills.data?.length,
      content: <EntrySection kind="skills" entries={skills.data ?? []} /> },
    { id: "resume", title: "Resume", complete: hasResume,
    content: <ResumeSection hasResume={hasResume} storageAvailable={!storage.error} uploadMaxBytes={resumeUploadMaxBytes}
      analysisAvailable={Boolean(process.env.GEMINI_API_KEY?.trim())} savedSkills={skills.data?.map(({ name }) => name) ?? []} /> },
  ];
  const completion = profileCompletion(sections.map(({ complete }) => complete));

  return (
    <main className="section-tint min-h-screen py-8 sm:py-12">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-8">
        <header className="mb-7 rounded-2xl border border-blue-100 bg-blue-50 p-5 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Applicant Dashboard</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link className="button outline" href="/jobs">Browse jobs</Link>
            <Link className="button outline" href="/applicant/applications">My applications</Link>
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <p className="muted">Manage your SmartHire profile and resume.</p>
            <Link className="text-sm font-semibold text-blue-800 underline underline-offset-2" href="/employer-registration">Employer access</Link>
          </div>
        </header>
        {failed ? (
          <p className="card" role="alert">Your profile could not be loaded. Refresh the page to try again.</p>
        ) : (
          <ProfileNavigation sections={sections} completion={storage.error ? null : completion} />
        )}
      </div>
    </main>
  );
}
