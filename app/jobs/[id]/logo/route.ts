import { z } from "zod";
import { createPublicJobsClient } from "@/lib/jobs/search";
import { companyLogoPath } from "@/lib/employer/server";
import { companyLogoServerStorage, logoMaxBytes } from "@/lib/employer/logo";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response(null, { status: 404, headers });
  const client = createPublicJobsClient();
  const { data } = await client.from("jobs").select("company_id").eq("id", id)
    .eq("show_company_logo", true).is("closed_at", null).not("published_at", "is", null).maybeSingle();
  if (!data?.company_id) return new Response(null, { status: 404, headers });
  const bucket = companyLogoServerStorage();
  const logo = bucket && (await bucket.download(companyLogoPath(data.company_id), undefined, { cache: "no-store" })).data;
  if (!logo || !logo.size || logo.size > logoMaxBytes || logo.type.split(";")[0] !== "image/webp") {
    return new Response(null, { status: 404, headers });
  }
  return new Response(logo, { headers: { ...headers, "Content-Type": "image/webp" } });
}
