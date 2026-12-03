import { z } from "zod";
import { resumePath, resumeWriter } from "@/lib/applicant/resume-storage";
import { resumeMimeType } from "@/lib/applicant/resume-validation";
import { getAccount } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
};

export async function GET(_: Request, { params }: { params: Promise<{ job: string; applicant: string }> }) {
  const { job, applicant } = await params;
  const unavailable = () => new Response("Resume unavailable.", { status: 404, headers });
  if (!z.uuid().safeParse(job).success || !z.uuid().safeParse(applicant).success) return unavailable();
  const client = await createClient();
  const account = await getAccount(client);
  if (account.status !== "active" || account.role !== "employer") return unavailable();
  // Application RLS authorizes the company's current owner. Only explicit resume consent permits this read.
  const { data } = await client.from("job_applications").select("applicant_id")
    .eq("job_id", job).eq("applicant_id", applicant).eq("share_profile_resume", true).maybeSingle();
  if (!data) return unavailable();
  const stored = await resumeWriter()?.download(resumePath(data.applicant_id), undefined, { cache: "no-store" });
  if (!stored?.data || stored.data.type.split(";")[0] !== resumeMimeType) return unavailable();
  return new Response(stored.data.stream(), { headers: {
    ...headers, "Content-Type": resumeMimeType, "Content-Disposition": 'inline; filename="profile-resume.pdf"',
  } });
}
