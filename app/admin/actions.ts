"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { hasAdminMfa } from "@/lib/employer/server";
import { createClient } from "@/lib/supabase/server";
import type { ProfileFormState } from "@/lib/applicant/profile";

export async function reviewEmployerRequest(requestId: string, _: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  await requireRole("admin");
  const id = z.uuid().safeParse(requestId);
  const decision = z.enum(["approved", "declined"]).safeParse(form.get("decision"));
  if (!id.success || !decision.success) return { error: "Choose a valid request and decision." };
  const client = await createClient();
  if (!await hasAdminMfa(client)) return { error: "Verify your authenticator before reviewing requests." };
  const { error } = await client.rpc("review_employer_request", { p_request_id: id.data, p_decision: decision.data });
  if (error) return { error: "The request could not be reviewed. Refresh to check its latest status." };
  revalidatePath("/admin");
  return { saved: true };
}

export async function reviewCompanyVerification(submission: string, _: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  await requireRole("admin");
  const id = z.uuid().safeParse(submission);
  const decision = z.enum(["verified", "rejected"]).safeParse(form.get("decision"));
  const reason = z.string().trim().max(1000).safeParse(form.get("reason"));
  if (!id.success || !decision.success || !reason.success || (decision.data === "rejected" && !reason.data)) {
    return { error: "Enter a rejection reason of up to 1,000 characters or choose Approve." };
  }
  const client = await createClient();
  if (!await hasAdminMfa(client)) return { error: "Verify your authenticator before making a decision." };
  const { error } = await client.rpc("review_company_verification", { submission: id.data, decision: decision.data, reason: reason.data });
  if (error) return { error: "This submission could not be reviewed. Confirm the company identity and refresh the queue." };
  revalidatePath("/admin");
  revalidatePath("/employer");
  return { saved: true };
}
