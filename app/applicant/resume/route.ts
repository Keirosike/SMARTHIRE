import { revalidatePath } from "next/cache";
import { getAccount } from "@/lib/auth/session";
import { authUrl } from "@/lib/auth/config";
import { createClient } from "@/lib/supabase/server";
import { resumeBucket, resumePath, resumeWriter } from "@/lib/applicant/resume-storage";
import { isValidResume, resumeMaxBytes, resumeMimeType } from "@/lib/applicant/resume-validation";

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

async function readUpload(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, length);
      length += value.byteLength;
      if (length > resumeMaxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

export async function GET() {
  const session = await applicantSession();
  if (session.error) return session.error;
  const { data, error } = await session.client.storage.from(resumeBucket).download(resumePath(session.userId));
  if (error || !data) return failure("Resume unavailable.", 404);
  return new Response(data, { headers: {
    ...headers,
    "Content-Type": resumeMimeType,
    "Content-Disposition": 'attachment; filename="SmartHire-resume.pdf"',
  } });
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== authUrl("/").origin) return failure("Upload origin is not allowed.", 403);
  const session = await applicantSession();
  if (session.error) return session.error;
  if (request.headers.get("content-type") !== resumeMimeType) return failure("Choose a PDF file.", 415);
  if (Number(request.headers.get("content-length")) > resumeMaxBytes) return failure("Use a PDF up to 5 MiB.", 413);
  let bytes;
  try {
    bytes = await readUpload(request);
  } catch {
    return failure("Upload could not be read. Try again.", 400);
  }
  if (bytes === null) return failure("Use a PDF up to 5 MiB.", 413);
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
}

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
