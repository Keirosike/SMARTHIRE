import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const resumeBucket = "applicant-resumes";
export const resumeFilename = "resume.pdf";
export const resumePath = (userId: string) => `${userId}/${resumeFilename}`;

export function resumeWriter() {
  const key = process.env.SUPABASE_RESUME_STORAGE_KEY;
  if (!key) return null;
  return createClient(getSupabaseConfig().url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  }).storage.from(resumeBucket);
}
