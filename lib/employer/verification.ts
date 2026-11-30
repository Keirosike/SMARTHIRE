import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const verificationBucket = "company-verification-documents";
export const evidenceKinds = ["registration", "permit"] as const;
export const evidenceHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
export const verificationVercel = process.env.VERCEL === "1";
export const verificationVercelMaxBytes = 4 * 1024 * 1024;
export function verificationStorage() {
  const key = process.env.SUPABASE_COMPANY_VERIFICATION_STORAGE_KEY;
  if (!key) return null;
  return createClient(getSupabaseConfig().url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  }).storage.from(verificationBucket);
}
