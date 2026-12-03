"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { getEmployerCompany } from "@/lib/employer/server";
import { createClient } from "@/lib/supabase/server";
import type { ProfileFormState } from "@/lib/applicant/profile";

import { employmentTypes, workArrangements } from "@/lib/jobs/metadata";

const listing = z.object({
  employment_type: z.union([z.enum(employmentTypes), z.literal("")]).optional(),
  work_arrangement: z.union([z.enum(workArrangements), z.literal("")]).optional(),
  salary_label: z.string().trim().max(120).optional(),
  show_company_logo: z.enum(["", "Show on this listing", "Keep private"]).optional(),
  title: z.string().trim().min(1).max(160),
  location: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(6000),
  skills: z.string().transform((value) => value.split(",").map((skill) => skill.trim()).filter(Boolean))
    .pipe(z.array(z.string().max(80)).min(1).max(12)),
});

export async function saveJobDraft(draft: string | null, _: ProfileFormState, data: FormData): Promise<ProfileFormState> {
  const { user } = await requireRole("employer");
  if (draft && !z.uuid().safeParse(draft).success) return { error: "Choose a valid draft." };
  const input = listing.safeParse(Object.fromEntries(data));
  if (!input.success) return { error: "Enter the job details and up to 12 comma-separated skills." };
  const client = await createClient();
  const { company } = await getEmployerCompany(client, user.id);
  if (!company || company.owner_profile_id !== user.id) return { error: "Company ownership is required." };
  const { title, location, description, skills } = input.data;
  const { error } = await client.rpc("save_job_draft_details", {
    target: company.id, draft, job_title: title, job_location: location, job_description: description, skills,
    job_type: input.data.employment_type ?? "", arrangement: input.data.work_arrangement ?? "",
    salary: input.data.salary_label ?? "", include_logo: input.data.show_company_logo === "Show on this listing",
  });
  if (error) return { error: error.code === "42501" ? "Complete your company profile before saving a draft." : "The draft could not be saved." };
  revalidatePath("/employer/jobs");
  return { saved: true };
}

export async function publishDraft(id: string): Promise<ProfileFormState> {
  await requireRole("employer");
  if (!z.uuid().safeParse(id).success) return { error: "Choose a valid draft." };
  const client = await createClient();
  const { error } = await client.rpc("publish_job_draft", { target: id });
  if (error) return { error: error.code === "42501" ? "Complete your company profile before publishing." : "The listing could not be published." };
  revalidatePath("/jobs");
  revalidatePath("/employer/jobs");
  return { saved: true };
}

export async function applyForJob(id: string, employer: string, _: ProfileFormState, data: FormData): Promise<ProfileFormState> {
  await requireRole("applicant");
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(employer).success || data.get("consent") !== "on") {
    return { error: "Confirm what you want to share before applying." };
  }
  const client = await createClient();
  const { error } = await client.rpc("apply_with_profile_resume", { target: id, employer, share_resume: true });
  if (error?.code === "23505") return { error: "You already applied for this job." };
  if (error) return { error: "Application could not be submitted. Check that the job is open and your profile has a display name and resume." };
  revalidatePath("/jobs/" + id);
  revalidatePath("/applicant/applications");
  return { saved: true };
}

export async function closeJob(id: string): Promise<ProfileFormState> {
  await requireRole("employer");
  if (!z.uuid().safeParse(id).success) return { error: "Choose a valid job." };
  const client = await createClient();
  const { error } = await client.rpc("close_job", { target: id });
  if (error) return { error: "The job could not be closed." };
  revalidatePath("/jobs");
  revalidatePath("/jobs/" + id);
  revalidatePath("/employer/jobs");
  return { saved: true };
}

export async function reviewApplication(job: string, applicant: string, _: ProfileFormState, data: FormData): Promise<ProfileFormState> {
  await requireRole("employer");
  const status = z.enum(["submitted", "shortlisted", "declined"]).safeParse(data.get("status"));
  if (!status.success || !z.uuid().safeParse(job).success || !z.uuid().safeParse(applicant).success) return { error: "Choose a valid status." };
  const client = await createClient();
  const { data: changed, error } = await client.from("job_applications").update({ status: status.data })
    .eq("job_id", job).eq("applicant_id", applicant).select("job_id").maybeSingle();
  if (error || !changed) return { error: "The status could not be saved." };
  revalidatePath("/employer/jobs");
  return { saved: true };
}
