"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { getEmployerCompany } from "@/lib/employer/server";
import { createClient } from "@/lib/supabase/server";
import type { ProfileFormState } from "@/lib/applicant/profile";

import { employmentTypes, workArrangements } from "@/lib/jobs/metadata";
import { featuredJobsTag } from "@/lib/jobs/featured";
import { screenQueuedResume, snapshotResume } from "@/lib/jobs/resume-screening";
import { resumeScreeningMode } from "@/lib/jobs/screening-config";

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

export async function editJobListing(id: string, _: ProfileFormState, data: FormData): Promise<ProfileFormState> {
  await requireRole("employer");
  const input = listing.safeParse(Object.fromEntries(data));
  if (!z.uuid().safeParse(id).success || !input.success) return { error: "Enter valid job details and up to 12 comma-separated skills." };
  const { skills, ...fields } = input.data;
  const client = await createClient();
  const { error } = await client.rpc("edit_recruitment_listing", { target: id, fields, skills });
  if (error) return { error: error.code === "42501" ? "You need a complete company profile and ownership of this listing." : "The listing could not be saved." };
  revalidateTag(featuredJobsTag);
  revalidatePath("/jobs");
  revalidatePath("/jobs/" + id);
  revalidatePath("/employer", "layout");
  return { saved: true };
}

export async function deleteJobListing(id: string, _: ProfileFormState, data: FormData): Promise<ProfileFormState> {
  await requireRole("employer");
  if (!z.uuid().safeParse(id).success || data.get("confirm") !== "on") return { error: "Confirm deletion to continue." };
  const client = await createClient();
  const { error } = await client.rpc("delete_recruitment_listing", { target: id });
  if (error) return { error: error.code === "23503" ? "This listing has applications. Close it to stop accepting new applications." : "The listing could not be deleted." };
  revalidateTag(featuredJobsTag);
  revalidatePath("/jobs");
  revalidatePath("/jobs/" + id);
  revalidatePath("/employer", "layout");
  redirect("/employer/jobs");
}

export async function applyForJob(id: string, employer: string, _: ProfileFormState, data: FormData): Promise<ProfileFormState> {
  const { user, onboardingComplete } = await requireRole("applicant");
  if (!onboardingComplete) return { error: "Finish your Applicant setup before applying." };
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(employer).success || data.get("consent") !== "on") {
    return { error: "Confirm what you want to share before applying." };
  }
  const client = await createClient();
  const { data: existing, error: lookupError } = await client.from("job_applications").select("job_id")
    .eq("job_id", id).eq("applicant_id", user.id).maybeSingle();
  if (existing) return { error: "You already applied for this job." };
  if (lookupError) return { error: "Application eligibility could not be checked. Try again." };
  const version = await snapshotResume(client, user.id).catch(() => null);
  if (!version) return { error: "Your resume could not be saved with this application. Check that your profile has a readable PDF and try again." };
  const screen = resumeScreeningMode() !== "disabled" && data.get("screen_resume") === "on";
  const { error } = await client.rpc("submit_resume_application", {
    target: id, employer, version, share_resume: true, screen, rank: screen && data.get("rank_resume") === "on",
  });
  if (error?.code === "23505") return { error: "You already applied for this job." };
  if (error) return { error: "Application could not be submitted. Check that the job is open and your personal information and resume are complete." };
  if (screen) after(async () => {
    try {
      await screenQueuedResume(user.id, id);
    } catch {
      console.warn("Application screening was interrupted.");
    }
  });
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

export async function reopenJob(id: string, _: ProfileFormState, data: FormData): Promise<ProfileFormState> {
  await requireRole("employer");
  if (!z.uuid().safeParse(id).success || data.get("confirm") !== "on") return { error: "Confirm reopening to continue." };
  const client = await createClient();
  const { error } = await client.rpc("reopen_job", { target: id });
  if (error) return { error: error.code === "22023" ? "The listing could not be reopened. Check the application deadline and company profile." : "The listing could not be reopened." };
  revalidateTag(featuredJobsTag);
  revalidatePath("/jobs");
  revalidatePath("/jobs/" + id);
  revalidatePath("/employer", "layout");
  return { saved: true };
}

export async function reportScreeningCorrection(id: string, _: ProfileFormState, data: FormData): Promise<ProfileFormState> {
  await requireRole("applicant");
  const correction = z.string().trim().min(1).max(1000).safeParse(data.get("correction"));
  if (!z.uuid().safeParse(id).success || !correction.success) return { error: "Describe the correction in 1 to 1,000 characters." };
  const client = await createClient();
  const { error } = await client.rpc("report_screening_correction", { target: id, correction: correction.data });
  if (error) return { error: "The correction could not be sent." };
  revalidatePath("/applicant/applications");
  return { saved: true };
}

export async function withdrawScreening(id: string, _: ProfileFormState, data: FormData): Promise<ProfileFormState> {
  await requireRole("applicant");
  if (!z.uuid().safeParse(id).success || data.get("confirm") !== "on") return { error: "Confirm withdrawal to continue." };
  const client = await createClient();
  const { error } = await client.rpc("withdraw_resume_screening", { target: id });
  if (error) return { error: "Consent could not be withdrawn." };
  revalidatePath("/applicant/applications");
  return { saved: true };
}

export async function confirmScreeningSkill(job: string, applicant: string, _: ProfileFormState, data: FormData): Promise<ProfileFormState> {
  await requireRole("employer");
  const input = z.object({ skill: z.string().trim().min(1).max(80), reason: z.string().trim().min(1).max(1000) }).safeParse(Object.fromEntries(data));
  if (!input.success || !z.uuid().safeParse(job).success || !z.uuid().safeParse(applicant).success) return { error: "Enter the verified skill and the reason for the correction." };
  const client = await createClient();
  const { error } = await client.rpc("confirm_screening_skill", { target: job, candidate: applicant, corrected_skill: input.data.skill, reason_text: input.data.reason });
  if (error) return { error: error.code === "23505" ? "That skill already has evidence." : "The correction could not be applied." };
  revalidatePath("/employer", "layout");
  revalidatePath("/applicant/applications");
  return { saved: true };
}

export async function reviewApplication(job: string, applicant: string, selectedStatus: string, _: ProfileFormState, data: FormData): Promise<ProfileFormState> {
  await requireRole("employer");
  const status = z.enum(["submitted", "shortlisted", "declined"]).safeParse(selectedStatus);
  if (!status.success || !z.uuid().safeParse(job).success || !z.uuid().safeParse(applicant).success) return { error: "Choose a valid status." };
  if (data.get("confirm") !== "on") return { error: "Confirm the candidate status change before continuing." };
  const client = await createClient();
  const { data: changed, error } = await client.from("job_applications").update({ status: status.data })
    .eq("job_id", job).eq("applicant_id", applicant).is("employer_hidden_at", null).select("job_id").maybeSingle();
  if (error || !changed) return { error: "The status could not be saved." };
  revalidatePath("/employer", "layout");
  return { saved: true };
}

export async function hideDeclinedCandidate(job: string, applicant: string, _: ProfileFormState, data: FormData): Promise<ProfileFormState> {
  await requireRole("employer");
  if (!z.uuid().safeParse(job).success || !z.uuid().safeParse(applicant).success || data.get("confirm") !== "on") {
    return { error: "Confirm which declined candidate to hide." };
  }
  const client = await createClient();
  const { error } = await client.rpc("hide_declined_candidate", { target: job, candidate: applicant });
  if (error) return { error: "The candidate could not be hidden. Check that the application is declined." };
  revalidatePath("/employer", "layout");
  return { saved: true };
}
