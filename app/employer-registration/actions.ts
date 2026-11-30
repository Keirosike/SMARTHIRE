"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { ProfileFormState } from "@/lib/applicant/profile";

export async function submitEmployerRequest(_: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  await requireRole("applicant");
  const companyName = z.string().trim().min(1).max(200).safeParse(form.get("companyName"));
  if (!companyName.success || form.get("acknowledgement") !== "on") {
    return { error: "Enter a company name and confirm the platform role change." };
  }
  const client = await createClient();
  const { error } = await client.from("employer_requests").insert({
    company_name: companyName.data, acknowledgement: true,
  });
  if (error?.code !== "23505" && error) return { error: "The request could not be submitted. Try again." };
  revalidatePath("/employer-registration");
  return { saved: true };
}
