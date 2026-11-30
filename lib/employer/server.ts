import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Company } from "./company";

type Client = Awaited<ReturnType<typeof createClient>>;

export const companyLogoBucket = "company-logos";
export const companyLogoFilename = "logo.webp";
export const companyLogoPath = (companyId: string) => `${companyId}/${companyLogoFilename}`;

export async function getEmployerCompany(client: Client, userId: string) {
  const { data, error } = await client.from("company_members")
    .select("company:companies!company_members_company_id_fkey(id,owner_profile_id,name,industry,description,location,website,contact_email,contact_phone)")
    .eq("profile_id", userId).maybeSingle<{ company: Company | null }>();
  return { company: data?.company ?? null, error: error ?? (data && !data.company ? new Error("Company unavailable") : null) };
}

export async function hasAdminMfa(client: Client) {
  const { data, error } = await client.auth.getClaims();
  return !error && data?.claims.aal === "aal2";
}
