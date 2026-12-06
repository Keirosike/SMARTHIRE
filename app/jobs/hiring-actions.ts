"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { ProfileFormState } from "@/lib/applicant/profile";

export async function advanceHiring(role: "employer" | "applicant", job: string, candidate: string, stage: string,
  expectedEvent: number | null, _: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  const { user } = await requireRole(role);
  const input = z.object({
    interview: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).optional(),
    details: z.string().trim().max(2000).optional(),
    notes: z.string().trim().max(2000).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!input.success || !z.uuid().safeParse(job).success || !z.uuid().safeParse(candidate).success) {
    return { error: "Check the interview time and details." };
  }
  const { interview, details, notes } = input.data;
  const scheduledAt = interview ? interview + ":00+08:00" : null;
  if (stage === "interview_invited" && (!scheduledAt || !details || !(Date.parse(scheduledAt) > Date.now()))) {
    return { error: "Enter a future interview time and meeting details." };
  }
  if (stage === "offer_sent" && !details) return { error: "Enter the offer details." };
  const client = await createClient();
  const { error } = await client.rpc("advance_application_hiring", {
    target: job, candidate: role === "applicant" ? user.id : candidate, next_stage: stage,
    scheduled_at: scheduledAt, message: details || null, employer_notes: notes || null, expected_event: expectedEvent,
  });
  if (error) return { error: error.code === "22023" ? "This action is unavailable at the current stage or interview time. Refresh to check the latest status." : "The application could not be updated." };
  revalidatePath("/employer", "layout");
  revalidatePath("/applicant", "layout");
  return { saved: true };
}
