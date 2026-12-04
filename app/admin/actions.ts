"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { adminWorkspace } from "@/lib/admin/workspace";
import type { ProfileFormState } from "@/lib/applicant/profile";
import { featuredJobsTag } from "@/lib/jobs/featured";

export async function setAccountStatus(target: string, status: string, _: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  const { client, verified } = await adminWorkspace();
  if (!verified) return { error: "Verify your authenticator before managing accounts." };
  const id = z.uuid().safeParse(target);
  const decision = z.enum(["active", "suspended"]).safeParse(status);
  if (!id.success || !decision.success || form.get("confirm") !== "on") return { error: "Confirm the account change before continuing." };
  const { error } = await client.rpc("admin_set_account_status", { target: id.data, new_status: decision.data });
  if (error) return { error: "The account status could not be changed." };
  revalidateTag(featuredJobsTag);
  revalidatePath("/admin", "layout");
  revalidatePath("/jobs");
  return { saved: true };
}

export async function moderateJob(target: string, _: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  const { client, verified } = await adminWorkspace();
  if (!verified) return { error: "Verify your authenticator before moderating jobs." };
  if (!z.uuid().safeParse(target).success || form.get("confirm") !== "on") return { error: "Confirm job closure before continuing." };
  const { error } = await client.rpc("admin_close_recruitment_job", { target });
  if (error) return { error: "The listing could not be closed." };
  revalidateTag(featuredJobsTag);
  revalidatePath("/admin", "layout");
  revalidatePath("/employer", "layout");
  revalidatePath("/jobs");
  revalidatePath("/jobs/" + target);
  return { saved: true };
}
