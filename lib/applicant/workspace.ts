import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { resumeBucket, resumeFilename } from "./resume-storage";

export async function getApplicantWorkspace() {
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
  return {
    client, user, profile, details, education, experience, skills, storage,
    hasResume: storage.data?.some(({ name }) => name === resumeFilename) ?? false,
    failed: [profile, details, education, experience, skills].some(({ error }) => error),
  };
}
