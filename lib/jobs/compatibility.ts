import "server-only";
import { getCurrentAccount } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type Compatibility = {
  version: string; score: number; recommended: boolean;
  breakdown: { requirement: string; kind: string; weight: number; credit: number;
    category: "exact" | "equivalent" | "related" | "missing"; source: string | null; concept?: string | null;
    evidenceLabel?: string | null; evidenceExcerpt?: string | null }[];
};

// The database function accepts at most 20 job IDs per request.
const compatibilityBatchSize = 20;

export async function getMyCompatibility(targets: string[]) {
  const account = await getCurrentAccount();
  if (account.status !== "active" || account.role !== "applicant" || !targets.length) {
    return { scores: {} as Record<string, Compatibility>, unavailable: false };
  }
  const client = await createClient();
  const uniqueTargets = [...new Set(targets)];
  const results = await Promise.all(Array.from({ length: Math.ceil(uniqueTargets.length / compatibilityBatchSize) }, (_, index) => {
    const start = index * compatibilityBatchSize;
    return client.rpc("my_job_compatibility", { targets: uniqueTargets.slice(start, start + compatibilityBatchSize) });
  }));
  const scores: Record<string, Compatibility> = {};
  for (const { data, error } of results) {
    if (!error) Object.assign(scores, data);
  }
  return { scores, unavailable: results.some(({ error }) => !!error) };
}
