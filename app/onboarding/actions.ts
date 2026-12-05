"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { readOwnedResume, resumeServiceClient } from "@/lib/applicant/resume-storage";
import { isValidResume, resumeMaxBytes } from "@/lib/applicant/resume-validation";
import type { ProfileFormState } from "@/lib/applicant/profile";

export async function reviewEducation(): Promise<ProfileFormState> {
  await requireRole("applicant");
  const client = await createClient();
  const { error } = await client.rpc("mark_applicant_education_reviewed");
  if (error) return { error: "Your progress could not be saved. Try again." };
  revalidatePath("/onboarding");
  return { saved: true };
}

export async function finishApplicantOnboarding(): Promise<ProfileFormState> {
  const account = await requireRole("applicant");
  if (account.onboardingComplete) redirect("/applicant");
  const client = await createClient();
  const service = resumeServiceClient();
  if (!service) return { error: "Resume verification is temporarily unavailable." };
  try {
    const resume = await readOwnedResume(client, account.user.id);
    if (resume.status !== "available" || resume.data.size > resumeMaxBytes
      || !await isValidResume(new Uint8Array(await resume.data.arrayBuffer()))) {
      return { error: "Upload a readable PDF on the Resume step before finishing setup." };
    }
    const { error } = await service.rpc("complete_applicant_onboarding", { candidate: account.user.id });
    if (error?.code === "22023") return { error: "Check your personal information, skills, work experience choice, and resume." };
    if (error) return { error: "Setup could not be finished. Try again." };
  } catch {
    return { error: "Setup could not be finished. Try again." };
  }
  revalidatePath("/applicant", "layout");
  redirect("/applicant");
}
