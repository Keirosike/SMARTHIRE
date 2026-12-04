"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { getEmployerCompany } from "@/lib/employer/server";
import { createClient } from "@/lib/supabase/server";
import type { ProfileFormState } from "@/lib/applicant/profile";

import { employmentTypes, workArrangements } from "@/lib/jobs/metadata";
import { featuredJobsTag } from "@/lib/jobs/featured";

const listing = z.object({
  responsibilities: z.string().trim().max(4000).optional(),
  required_qualifications: z.string().trim().max(4000).optional(),
  preferred_qualifications: z.string().trim().max(4000).optional(),
  education_requirements: z.string().trim().max(1000).optional(),
  experience_requirements: z.string().trim().max(1000).optional(),
  application_deadline: z.union([z.iso.date(), z.literal("")]).optional(),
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
  const { skills, ...fields } = input.data;
  const { data: saved, error } = await client.rpc("save_recruitment_draft", { target: company.id, draft, fields, skills });
  if (error || typeof saved !== "string") return { error: error?.code === "42501" ? "Complete your company profile before saving a draft." : "The draft could not be saved." };
  revalidatePath("/employer", "layout");
  if (!draft) redirect("/employer/jobs/" + saved + "/preview");
  return { saved: true };
}

export async function publishDraft(id: string): Promise<ProfileFormState> {
  await requireRole("employer");
  if (!z.uuid().safeParse(id).success) return { error: "Choose a valid draft." };
  const client = await createClient();
  const { error } = await client.rpc("publish_job_draft", { target: id });
  if (error) return { error: error.code === "42501" ? "Complete your company profile before publishing." :
    error.code === "22023" ? "Check that the draft is available and its application deadline has not passed." : "The listing could not be published." };
  revalidateTag(featuredJobsTag);
  revalidatePath("/jobs");
  revalidatePath("/employer", "layout");
  redirect("/employer/jobs");
}

export async function applyForJob(id: string, employer: string, _: ProfileFormState, data: FormData): Promise<ProfileFormState> {
  await requireRole("applicant");
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(employer).success || data.get("consent") !== "on") {
    return { error: "Confirm what you want to share before applying." };
  }
  const client = await createClient();
  const { error } = await client.rpc("submit_scored_application", {
    target: id, employer, share_resume: true, share_qualifications: data.get("share_qualifications") === "on",
  });
  if (error?.code === "23505") return { error: "You already applied for this job." };
  if (error) return { error: "Application could not be submitted. Check that the job is open and your profile has a display name and resume." };
  revalidatePath("/jobs");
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
  revalidateTag(featuredJobsTag);
  revalidatePath("/jobs");
  revalidatePath("/jobs/" + id);
  revalidatePath("/employer", "layout");
  return { saved: true };
}

export async function reviewApplication(job: string, applicant: string, selectedStatus: string, _: ProfileFormState, data: FormData): Promise<ProfileFormState> {
  await requireRole("employer");
  const status = z.enum(["submitted", "shortlisted", "declined"]).safeParse(selectedStatus);
  if (!status.success || !z.uuid().safeParse(job).success || !z.uuid().safeParse(applicant).success) return { error: "Choose a valid status." };
  if (data.get("confirm") !== "on") return { error: "Confirm the candidate status change before continuing." };
  const client = await createClient();
  const { data: changed, error } = await client.from("job_applications").update({ status: status.data })
    .eq("job_id", job).eq("applicant_id", applicant).select("job_id").maybeSingle();
  if (error || !changed) return { error: "The status could not be saved." };
  revalidatePath("/employer", "layout");
  return { saved: true };
}
