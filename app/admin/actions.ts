"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { hasAdminMfa } from "@/lib/employer/server";
import { createClient } from "@/lib/supabase/server";
import type { ProfileFormState } from "@/lib/applicant/profile";

export async function setAccountStatus(target: string, status: string, _: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  await requireRole("admin");
  const id = z.uuid().safeParse(target);
  const decision = z.enum(["active", "suspended"]).safeParse(status);
  if (!id.success || !decision.success || (status === "suspended" && form.get("confirm") !== "on")) {
    return { error: "Confirm the account suspension before continuing." };
  }
  const client = await createClient();
  if (!await hasAdminMfa(client)) return { error: "Verify your authenticator before managing accounts." };
  const { error } = await client.rpc("admin_set_account_status", { target: id.data, new_status: decision.data });
  if (error) return { error: "The account status could not be changed." };
  revalidatePath("/admin");
  revalidatePath("/jobs");
  return { saved: true };
}
