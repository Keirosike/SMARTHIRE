import "server-only";
import { cache } from "react";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { hasAdminMfa } from "@/lib/employer/server";

export const adminSections = [
  ["users", "User Management"], ["applicants", "Applicant Management"], ["employers", "Employer Management"],
  ["companies", "Company Management"], ["jobs", "Job Management"], ["applications", "Application Monitoring"],
] as const;

export const adminWorkspace = cache(async () => {
  const account = await requireRole("admin");
  const client = await createClient();
  const verified = await hasAdminMfa(client);
  return { client, account, verified };
});
