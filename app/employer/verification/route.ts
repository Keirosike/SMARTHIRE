import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authUrl } from "@/lib/auth/config";
import { getAccount } from "@/lib/auth/session";
import { getEmployerCompany } from "@/lib/employer/server";
import { evidenceHeaders, verificationStorage, verificationVercel, verificationVercelMaxBytes } from "@/lib/employer/verification";
import { isValidResume, resumeMaxBytes, resumeMimeType } from "@/lib/applicant/resume-validation";
import { readUpload } from "@/lib/http/read-upload";
import { createClient } from "@/lib/supabase/server";

const failure = (error: string, status: number) => Response.json({ error }, { status, headers: evidenceHeaders });
const input = z.object({
  registration_type: z.enum(["DTI", "SEC"]),
  registration_number: z.string().trim().min(1).max(80),
});

export async function POST(request: Request) {
  if (request.headers.get("origin") !== authUrl("/").origin) return failure("Upload origin is not allowed.", 403);
  const client = await createClient();
  const account = await getAccount(client);
  if (account.status !== "active" || account.role !== "employer") {
    return failure("An active Employer account is required.", account.status === "anonymous" ? 401 : 403);
  }
  const { company, error } = await getEmployerCompany(client, account.user.id);
  if (error) return failure("The company could not be loaded.", 503);
  if (!company || company.owner_profile_id !== account.user.id) return failure("Company ownership is required.", 403);

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data;")) return failure("Choose PDF documents to upload.", 415);
  let form: FormData;
  try {
    const limit = verificationVercel ? verificationVercelMaxBytes : 2 * resumeMaxBytes;
    const bytes = await readUpload(request, limit + 65536);
    if (!bytes) return failure(verificationVercel ? "The PDFs must total at most 4 MiB." : "Each PDF must be at most 5 MiB.", 413);
    form = await new Response(new Uint8Array(bytes), { headers: { "Content-Type": contentType } }).formData();
  } catch {
    return failure("The upload could not be read.", 400);
  }
  const fields = input.safeParse(Object.fromEntries(form));
  const registration = form.get("registration");
  const permit = form.get("permit");
  if (!fields.success || !(registration instanceof File) || (permit !== null && !(permit instanceof File))) {
    return failure("Enter the registration details and choose the required PDF.", 422);
  }
  if (form.getAll("registration").length !== 1 || form.getAll("permit").length > 1) {
    return failure("Choose one PDF per document.", 422);
  }
  const files = [{ name: "registration.pdf", file: registration }];
  if (permit instanceof File && (permit.name || permit.size)) files.push({ name: "permit.pdf", file: permit });
  if (verificationVercel && files.reduce((total, { file }) => total + file.size, 0) > verificationVercelMaxBytes) {
    return failure("The PDFs must total at most 4 MiB.", 413);
  }
  for (const { file } of files) {
    if (file.size > resumeMaxBytes || file.type !== resumeMimeType ||
      !await isValidResume(new Uint8Array(await file.arrayBuffer()))) {
      return failure("Choose readable PDFs up to 5 MiB each.", 422);
    }
  }

  const writer = verificationStorage();
  if (!writer) return failure("Verification uploads are temporarily unavailable.", 503);
  const submission = randomUUID();
  const uploaded: string[] = [];
  for (const { name, file } of files) {
    const path = [company.id, submission, name].join("/");
    const result = await writer.upload(path, file, { upsert: false, contentType: resumeMimeType, cacheControl: "0" });
    if (result.error) {
      if (uploaded.length) await writer.remove(uploaded);
      return failure("The documents could not be uploaded. Try again.", 502);
    }
    uploaded.push(path);
  }
  const result = await client.rpc("submit_company_verification", {
    target: company.id, submission, registration: fields.data.registration_type,
    registration_id: fields.data.registration_number, permit: files.length === 2,
  });
  if (result.error) {
    // Keep the evidence if the database response was lost after a possible commit.
    if (/^(22|23|42)/.test(result.error.code ?? "")) await writer.remove(uploaded);
    return failure("The submission could not be saved. Check profile completion and any pending review.", 409);
  }
  revalidatePath("/admin");
  revalidatePath("/employer");
  return Response.json({ saved: true }, { status: 201, headers: evidenceHeaders });
}
