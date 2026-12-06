import "server-only";
import { getCurrentAccount } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type Compatibility = {
  version: string; score: number; recommended: boolean;
  breakdown: { requirement: string; kind: string; weight: number; credit: number;
    category: "exact" | "equivalent" | "related" | "missing"; source: string | null; concept?: string | null;
    evidenceLabel?: string | null; evidenceExcerpt?: string | null }[];
};

export async function getMyCompatibility(targets: string[]) {
  const account = await getCurrentAccount();
  if (account.status !== "active" || account.role !== "applicant" || !targets.length) {
    return { scores: {} as Record<string, Compatibility>, unavailable: false };
  }
  const client = await createClient();
  const { data, error } = await client.rpc("my_job_compatibility", { targets });
  return { scores: (data ?? {}) as Record<string, Compatibility>, unavailable: !!error };
}
