"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { schemas, steps } from "@/lib/employer/company";
import { createClient } from "@/lib/supabase/server";
import type { ProfileFormState } from "@/lib/applicant/profile";

export async function saveCompanyStep(step: keyof typeof schemas, _: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  await requireRole("employer");
  if (!Object.hasOwn(schemas, step)) return { error: "Choose a valid onboarding step." };
  const parsed = schemas[step].safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check required fields, email addresses, website links, and establishment year." };
  const client = await createClient();
  const { error } = await client.rpc("save_company_onboarding_step", { step, fields: parsed.data });
  if (error) return { error: "The company profile could not be saved. Check that you own the company and try again." };
  revalidatePath("/employer", "layout");
  const next = steps[steps.indexOf(step) + 1];
  redirect(next ? "/employer/company/edit?step=" + next : "/employer/jobs");
}
