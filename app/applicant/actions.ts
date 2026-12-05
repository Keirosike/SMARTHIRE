"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { entrySchemas, personalSchema, type EntryKind, type ProfileFormState } from "@/lib/applicant/profile";
import { suggestedSkills } from "@/lib/applicant/suggested-skills";

function refreshApplicantProfile() {
  revalidatePath("/applicant", "layout");
  revalidatePath("/onboarding");
}

export async function savePersonal(_: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  await requireRole("applicant");
  const parsed = personalSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter a display name, headline, and location within the field limits." };
  const values = parsed.data;
  const client = await createClient();
  const { error } = await client.rpc("save_applicant_details", {
    applicant_name: values.display_name,
    applicant_headline: values.headline,
    applicant_location: values.location,
    applicant_phone: values.phone,
    applicant_summary: values.summary,
  });
  if (error) return { error: "Personal information could not be saved. Try again." };
  refreshApplicantProfile();
  return { saved: true };
}

export async function saveEntry(kind: EntryKind, id: string | undefined, _: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  const { user } = await requireRole("applicant");
  if (!Object.hasOwn(entrySchemas, kind) || (id !== undefined && !z.uuid().safeParse(id).success)) {
    return { error: "Invalid profile entry." };
  }
  const parsed = entrySchemas[kind].safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { error: parsed.error.issues.find((issue) => issue.path.includes("end_date"))?.message
      ?? "Complete the required fields and check their length." };
  }
  const client = await createClient();
  const entries = client.from(`applicant_${kind}`);
  const result = id
    ? await entries.update(parsed.data).eq("id", id).eq("applicant_id", user.id).select("id").maybeSingle()
    : await entries.insert({ ...parsed.data, applicant_id: user.id }).select("id").single();
  if (result.error?.code === "23505" && kind === "skills") return { error: "That skill is already in your profile." };
  if (result.error || !result.data) return { error: "The entry could not be saved. Try again." };
  refreshApplicantProfile();
  return { saved: true };
}

export async function removeEntry(kind: EntryKind, id: string): Promise<ProfileFormState> {
  const { user } = await requireRole("applicant");
  if (!Object.hasOwn(entrySchemas, kind) || !z.uuid().safeParse(id).success) return { error: "Invalid profile entry." };
  const client = await createClient();
  const { data, error } = await client.from(`applicant_${kind}`).delete()
    .eq("id", id).eq("applicant_id", user.id).select("id").maybeSingle();
  if (error || !data) return { error: "The entry could not be removed. Try again." };
  refreshApplicantProfile();
  return { saved: true };
}

export async function setNoWorkExperience(noWorkExperience: boolean): Promise<ProfileFormState> {
  const { user } = await requireRole("applicant");
  if (typeof noWorkExperience !== "boolean") return { error: "Choose a valid work experience option." };
  const client = await createClient();
  const { data, error } = await client.from("applicant_details")
    .update({ no_work_experience: noWorkExperience }).eq("applicant_id", user.id).select("applicant_id").maybeSingle();
  if (error || !data) return { error: "Your choice could not be saved. Try again." };
  refreshApplicantProfile();
  return { saved: true };
}

export async function saveSuggestedSkills(_: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  await requireRole("applicant");
  const selected = z.array(z.enum(suggestedSkills)).min(1).max(suggestedSkills.length).safeParse(form.getAll("skills"));
  if (!selected.success) return { error: "Choose at least one skill from the list." };
  return addSelectedSkills(selected.data);
}

export async function saveResumeSkills(_: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  await requireRole("applicant");
  const selected = z.array(z.string().trim().min(1).max(80)).min(1).max(12).safeParse(form.getAll("skills"));
  if (!selected.success) return { error: "Choose at least one extracted skill to save." };
  return addSelectedSkills(selected.data);
}

async function addSelectedSkills(names: string[]): Promise<ProfileFormState> {
  const client = await createClient();
  const { error } = await client.rpc("add_applicant_skills", { skill_names: [...new Set(names)] });
  if (error) return { error: "Your skills could not be saved. Try again." };
  refreshApplicantProfile();
  return { saved: true };
}
