import { revalidatePath } from "next/cache";
import { authUrl } from "@/lib/auth/config";
import { getAccount } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { readUpload } from "@/lib/http/read-upload";
import { checkRequestBudget } from "@/lib/http/request-budget";
import { measureRequest } from "@/lib/http/request-metrics";
import { companyLogoBucket, companyLogoFilename, companyLogoPath, getEmployerCompany } from "@/lib/employer/server";
import { companyLogoServerStorage, logoMaxBytes, logoTypes, normalizeCompanyLogo } from "@/lib/employer/logo";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const failure = (error: string, status: number) => Response.json({ error }, { status, headers });

async function companySession(write: boolean) {
  const client = await createClient();
  const account = await getAccount(client);
  if (account.status !== "active" || account.role !== "employer") {
    return { error: failure("An active Employer account is required.", account.status === "anonymous" ? 401 : 403) };
  }
  const { company, error } = await getEmployerCompany(client, account.user.id);
  if (error) return { error: failure("The company could not be loaded.", 503) };
  if (!company) return { error: failure("Create or join a company before accessing a logo.", 404) };
  if (write && company.owner_profile_id !== account.user.id) return { error: failure("Only the company owner can manage its logo.", 403) };
  return { client, companyId: company.id };
}

export async function GET() {
  const session = await companySession(false);
  if (session.error) return session.error;
  const path = companyLogoPath(session.companyId);
  const bucket = session.client.storage.from(companyLogoBucket);
  const download = await bucket.download(path, undefined, { cache: "no-store" });
  let logo = download.data;
  if (!logo) {
    // Hosted Storage can hide an existing object from GET. Confirm exact object visibility
    // with the user's own Storage RLS before any server-side retrieval.
    const visible = await bucket.list(session.companyId, { search: companyLogoFilename });
    if (visible.error || !visible.data.some(({ name }) => name === companyLogoFilename)) {
      return failure("Company logo unavailable.", 404);
    }
    const serverStorage = companyLogoServerStorage();
    if (!serverStorage) return failure("Company logo retrieval is temporarily unavailable.", 503);
    logo = (await serverStorage.download(path, undefined, { cache: "no-store" })).data;
    if (!logo) return failure("Company logo could not be loaded.", 502);
  }
  if (logo.type.split(";")[0] !== "image/webp") {
    return failure("Company logo was returned in an unexpected format.", 502);
  }
  return new Response(logo, { headers: { ...headers, "Content-Type": "image/webp" } });
}

export const POST = measureRequest("company.logo.upload", async (request) => {
  if (request.headers.get("origin") !== authUrl("/").origin) return failure("Upload origin is not allowed.", 403);
  const session = await companySession(true);
  if (session.error) return session.error;
  const suppliedType = request.headers.get("content-type");
  if (!logoTypes.some((type) => type === suppliedType)) return failure("Choose a PNG, JPEG, or WebP logo.", 415);
  if (Number(request.headers.get("content-length")) > logoMaxBytes) return failure("Choose an image up to 2 MiB.", 413);
  const budget = await checkRequestBudget(session.client, "logo-upload");
  if (budget) return budget;

  let bytes;
  try {
    bytes = await readUpload(request, logoMaxBytes);
  } catch {
    return failure("Upload could not be read. Try again.", 400);
  }
  if (!bytes) return failure("Choose an image up to 2 MiB.", 413);
  const normalized = await normalizeCompanyLogo(bytes);
  if (!normalized) return failure("Choose a readable PNG, JPEG, or WebP image.", 422);

  const current = await companySession(true);
  if (current.error) return current.error;
  if (session.companyId !== current.companyId) return failure("The company changed. Refresh and try again.", 403);
  const writer = companyLogoServerStorage();
  if (!writer) return failure("Logo uploads are temporarily unavailable.", 503);
  const { error } = await writer.upload(companyLogoPath(current.companyId), normalized, {
    contentType: "image/webp", upsert: true, cacheControl: "0",
  });
  if (error) return failure("The logo could not be uploaded. Try again.", 502);
  revalidatePath("/employer");
  return Response.json({ saved: true }, { headers });
});

export async function DELETE(request: Request) {
  if (request.headers.get("origin") !== authUrl("/").origin) return failure("Delete origin is not allowed.", 403);
  const session = await companySession(true);
  if (session.error) return session.error;
  const writer = companyLogoServerStorage();
  if (!writer) return failure("Logo removal is temporarily unavailable.", 503);
  const { error } = await writer.remove([companyLogoPath(session.companyId)]);
  if (error) return failure("The logo could not be removed. Try again.", 502);
  revalidatePath("/employer");
  return Response.json({ saved: true }, { headers });
}
