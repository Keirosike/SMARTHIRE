import { cache } from "react";
import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const dashboards = {
  applicant: "/applicant",
  employer: "/employer",
  admin: "/admin",
} as const;

export type Role = keyof typeof dashboards;
type Client = Awaited<ReturnType<typeof createClient>>;

export function accountHome(account: { role: Role; onboardingComplete: boolean }) {
  return account.role === "applicant" && !account.onboardingComplete ? "/onboarding" : dashboards[account.role];
}

export async function getAccount(client: Client) {
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) return { status: "anonymous" } as const;

  return getAuthenticatedAccount(client, user);
}

// The caller must supply a user returned by the Supabase Auth server.
export async function getAuthenticatedAccount(client: Client, user: User) {
  if (!user.email_confirmed_at || user.is_anonymous) return { status: "unverified" } as const;

  const { data: profile, error } = await client.from("profiles")
    .select("role, account_status, applicant_onboarding_completed_at, applicant_education_reviewed_at").eq("id", user.id).maybeSingle();
  if (error || !profile) return { status: "unavailable" } as const;
  if (profile.account_status === "suspended") return { status: "suspended" } as const;
  const role: unknown = profile.role;
  if (profile.account_status !== "active" || (role !== "applicant" && role !== "employer" && role !== "admin")) {
    return { status: "unavailable" } as const;
  }

  return { status: "active", user, role, onboardingComplete: !!profile.applicant_onboarding_completed_at,
    educationReviewed: !!profile.applicant_education_reviewed_at } as const;
}

export const getCurrentAccount = cache(async () => getAccount(await createClient()));

export async function requireRole(role: Role) {
  const account = await getCurrentAccount();
  if (account.status !== "active") redirect(`/login?status=${account.status}`);
  if (account.role !== role) redirect(accountHome(account));
  return account;
}

export async function redirectActiveAccount() {
  const account = await getCurrentAccount();
  if (account.status === "active") redirect(accountHome(account));
}

export async function requireOnboardedApplicant() {
  const account = await requireRole("applicant");
  if (!account.onboardingComplete) redirect("/onboarding");
  return account;
}
