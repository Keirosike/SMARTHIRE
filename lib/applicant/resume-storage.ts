import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const resumeBucket = "applicant-resumes";
export const resumeFilename = "resume.pdf";
export const resumePath = (userId: string) => `${userId}/${resumeFilename}`;
export const submittedResumePath = (userId: string, version: string) => `${userId}/applications/${version}.pdf`;

export function resumeServiceClient() {
  const key = process.env.SUPABASE_RESUME_STORAGE_KEY;
  if (!key) return null;
  return createClient(getSupabaseConfig().url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export const resumeWriter = () => resumeServiceClient()?.storage.from(resumeBucket) ?? null;

export async function readOwnedResume(client: SupabaseClient, userId: string) {
  const path = resumePath(userId);
  const bucket = client.storage.from(resumeBucket);
  const { data } = await bucket.download(path, undefined, { cache: "no-store" });
  if (data) return { status: "available", data } as const;

  // Confirm visibility under the Applicant session before using the server credential.
  const visible = await bucket.list(userId, { search: resumeFilename });
  if (visible.error) return { status: "unavailable" } as const;
  if (!visible.data.some(({ name }) => name === resumeFilename)) return { status: "missing" } as const;
  const fallback = await resumeWriter()?.download(path, undefined, { cache: "no-store" });
  return fallback?.data ? { status: "available", data: fallback.data } as const : { status: "unavailable" } as const;
}
