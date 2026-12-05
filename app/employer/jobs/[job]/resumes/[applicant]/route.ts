import { z } from "zod";
import { resumePath, resumeWriter, submittedResumePath } from "@/lib/applicant/resume-storage";
import { hasPdfHeader, resumeMimeType } from "@/lib/applicant/resume-validation";
import { getAccount } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
};

export async function GET(request: Request, { params }: { params: Promise<{ job: string; applicant: string }> }) {
  const { job, applicant } = await params;
  const unavailable = () => new Response("Resume unavailable.", { status: 404, headers });
  if (!z.uuid().safeParse(job).success || !z.uuid().safeParse(applicant).success) return unavailable();
  const client = await createClient();
  const account = await getAccount(client);
  if (account.status !== "active" || account.role !== "employer") return unavailable();
  // Application RLS authorizes the company's current owner. Only explicit resume consent permits this read.
  const { data } = await client.from("job_applications").select("applicant_id, submitted_resume_version")
    .eq("job_id", job).eq("applicant_id", applicant).eq("share_profile_resume", true).maybeSingle();
  if (!data) return unavailable();
  const version = data.submitted_resume_version;
  if (version && !/^[a-f0-9]{64}$/.test(version)) return unavailable();
  const path = version ? submittedResumePath(data.applicant_id, version) : resumePath(data.applicant_id);
  const stored = await resumeWriter()?.download(path, undefined, { cache: "no-store" });
  if (!stored?.data || !await hasPdfHeader(stored.data)) return unavailable();
  const disposition = new URL(request.url).searchParams.get("download") === "1" ? "attachment" : "inline";
  return new Response(stored.data.stream(), { headers: {
    ...headers, "Content-Type": resumeMimeType, "Content-Disposition": disposition + '; filename="submitted-resume.pdf"',
  } });
}
