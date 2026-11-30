import { z } from "zod";
import { getAccount } from "@/lib/auth/session";
import { hasAdminMfa } from "@/lib/employer/server";
import { evidenceHeaders, evidenceKinds, verificationBucket, verificationStorage } from "@/lib/employer/verification";
import { createClient } from "@/lib/supabase/server";

export async function GET(_: Request, { params }: { params: Promise<{ id: string; kind: string }> }) {
  const { id, kind } = await params;
  const unavailable = () => new Response("Document unavailable.", { status: 404, headers: evidenceHeaders });
  if (!z.uuid().safeParse(id).success || !z.enum(evidenceKinds).safeParse(kind).success) return unavailable();
  const client = await createClient();
  const account = await getAccount(client);
  if (account.status !== "active" || (account.role !== "employer" &&
    (account.role !== "admin" || !await hasAdminMfa(client)))) return unavailable();
  const { data: submission } = await client.from("company_verifications").select("company_id, has_permit").eq("id", id).maybeSingle();
  if (!submission || (kind === "permit" && !submission.has_permit)) return unavailable();
  const bucket = client.storage.from(verificationBucket);
  const filename = kind + ".pdf";
  const prefix = submission.company_id + "/" + id;
  const path = prefix + "/" + filename;
  let document = (await bucket.download(path, undefined, { cache: "no-store" })).data;
  if (!document) {
    const visible = await bucket.list(prefix, { search: filename });
    if (!visible.data?.some(({ name }) => name === filename)) return unavailable();
    document = (await verificationStorage()?.download(path, undefined, { cache: "no-store" }))?.data ?? null;
  }
  if (!document || document.type.split(";")[0] !== "application/pdf") return unavailable();
  return new Response(document.stream(), { headers: {
    ...evidenceHeaders, "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="' + filename + '"',
  } });
}
