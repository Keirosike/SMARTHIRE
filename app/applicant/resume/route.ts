import { revalidatePath } from "next/cache";
import { getAccount } from "@/lib/auth/session";
import { authUrl } from "@/lib/auth/config";
import { createClient } from "@/lib/supabase/server";
import { readOwnedResume, resumePath, resumeWriter } from "@/lib/applicant/resume-storage";
import { hasPdfHeader, isValidResume, resumeUploadMaxBytes, resumeMimeType } from "@/lib/applicant/resume-validation";
import { readUpload } from "@/lib/http/read-upload";
import { checkRequestBudget } from "@/lib/http/request-budget";
import { measureRequest } from "@/lib/http/request-metrics";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const failure = (error: string, status: number) => Response.json({ error }, { status, headers });

async function applicantSession() {
  const client = await createClient();
  const account = await getAccount(client);
  if (account.status !== "active" || account.role !== "applicant") {
    return { error: failure("An active Applicant account is required.", account.status === "anonymous" ? 401 : 403) };
  }
  return { client, userId: account.user.id };
}

export async function GET(request: Request) {
  const session = await applicantSession();
  if (session.error) return session.error;
  const stored = await readOwnedResume(session.client, session.userId);
  if (stored.status !== "available" || !await hasPdfHeader(stored.data)) return failure("Resume unavailable.", 404);
  const { data } = stored;
  return new Response(data.stream(), { headers: {
    ...headers,
    "Content-Type": resumeMimeType,
    "Content-Disposition": (new URL(request.url).searchParams.get("view") === "1" ? "inline" : "attachment") +
      '; filename="SmartHire-resume.pdf"',
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  } });
}

export const POST = measureRequest("resume.upload", async (request) => {
  if (request.headers.get("origin") !== authUrl("/").origin) return failure("Upload origin is not allowed.", 403);
  const session = await applicantSession();
  if (session.error) return session.error;
  if (request.headers.get("content-type") !== resumeMimeType) return failure("Choose a PDF file.", 415);
  const limitMessage = "Use a PDF up to " + resumeUploadMaxBytes / (1024 * 1024) + " MiB.";
  if (Number(request.headers.get("content-length")) > resumeUploadMaxBytes) return failure(limitMessage, 413);
  const budget = await checkRequestBudget(session.client, "resume-upload");
  if (budget) return budget;
  let bytes;
  try {
    bytes = await readUpload(request, resumeUploadMaxBytes);
  } catch {
    return failure("Upload could not be read. Try again.", 400);
  }
  if (bytes === null) return failure(limitMessage, 413);
  if (!await isValidResume(bytes)) return failure("Choose a readable PDF with at least one page.", 422);

  // Check again after consuming and validating the body, before using privileged Storage access.
  const current = await applicantSession();
  if (current.error) return current.error;
  if (current.userId !== session.userId) return failure("Sign in again to upload.", 403);
  const writer = resumeWriter();
  if (!writer) return failure("Resume uploads are temporarily unavailable.", 503);
  const { error } = await writer.upload(resumePath(current.userId), Buffer.from(bytes), {
    contentType: resumeMimeType, upsert: true, cacheControl: "0",
  });
  if (error) return failure("Resume could not be uploaded. Try again.", 502);
  revalidatePath("/applicant");
  return Response.json({ saved: true }, { headers });
});

export async function DELETE(request: Request) {
  if (request.headers.get("origin") !== authUrl("/").origin) return failure("Delete origin is not allowed.", 403);
  const session = await applicantSession();
  if (session.error) return session.error;
  const writer = resumeWriter();
  if (!writer) return failure("Resume removal is temporarily unavailable.", 503);
  const { error } = await writer.remove([resumePath(session.userId)]);
  if (error) return failure("Resume could not be removed. Try again.", 502);
  revalidatePath("/applicant");
  return Response.json({ saved: true }, { headers });
}
