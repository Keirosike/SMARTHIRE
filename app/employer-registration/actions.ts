"use server";

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { ProfileFormState } from "@/lib/applicant/profile";

export async function enrollEmployer(_: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  await requireRole("applicant");
  if (form.get("acknowledgement") !== "on") {
    return { error: "Confirm that you want to continue as an Employer." };
  }
  const client = await createClient();
  const { error } = await client.rpc("enroll_employer");
  if (error) return { error: "Employer access could not be set up. Try again." };
  redirect("/employer");
}
