import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { createClient as createServiceClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { readOwnedResume, resumeWriter, submittedResumePath } from "@/lib/applicant/resume-storage";
import { isValidResume, resumeMaxBytes, resumeMimeType } from "@/lib/applicant/resume-validation";
import { recruitmentInstructions, recruitmentSchema, validateRecruitmentExtraction } from "@/lib/applicant/resume-analysis";
import { checkRequestBudget } from "@/lib/http/request-budget";
import { getSupabaseConfig } from "@/lib/supabase/config";

const responseSchema = z.object({ candidates: z.array(z.object({
  finishReason: z.literal("STOP"),
  content: z.object({ parts: z.array(z.object({ text: z.string().max(24000).optional(), thought: z.boolean().optional() })) }),
})).min(1) });

export async function snapshotResume(client: SupabaseClient, applicant: string) {
  const stored = await readOwnedResume(client, applicant);
  const writer = resumeWriter();
  if (stored.status !== "available" || !writer || !stored.data.size || stored.data.size > resumeMaxBytes) return null;
  const bytes = new Uint8Array(await stored.data.arrayBuffer());
  if (!await isValidResume(bytes)) return null;
  const version = createHash("sha256").update(bytes).digest("hex");
  const path = submittedResumePath(applicant, version);
  const { error } = await writer.upload(path, bytes, { contentType: resumeMimeType, upsert: false, cacheControl: "0" });
  if (error && !["409", "Duplicate", "ResourceAlreadyExists"].includes(String(error.statusCode ?? error.name))) {
    const existing = await writer.download(path, undefined, { cache: "no-store" });
    if (!existing.data || createHash("sha256").update(Buffer.from(await existing.data.arrayBuffer())).digest("hex") !== version) return null;
  }
  return version;
}

async function extractResume(client: SupabaseClient, applicant: string, version: string, bytes: Uint8Array) {
  if (process.env.SMARTHIRE_FICTIONAL_SCREENING !== "1") return null;
  const key = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
  if (!key || !/^gemini-[a-z0-9.-]+$/i.test(model)) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: consent } = await client.from("job_applications").select("job_id")
      .eq("applicant_id", applicant).eq("submitted_resume_version", version).eq("screening_consent", true)
      .eq("screening_status", "processing").limit(1).maybeSingle();
    if (!consent) return null;
    if (await checkRequestBudget(client, "resume-analysis")) return null;
    try {
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: AbortSignal.timeout(12000),
        cache: "no-store",
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: recruitmentInstructions }] },
          contents: [{ parts: [{ text: "Extract the evidenced qualifications." }, { inlineData: { mimeType: resumeMimeType, data: Buffer.from(bytes).toString("base64") } }] }],
          generationConfig: { maxOutputTokens: 4800, responseMimeType: "application/json", responseJsonSchema: recruitmentSchema },
        }),
      });
      if (response.status === 429 || response.status < 500 && !response.ok) return null;
      if (!response.ok) continue;
      const parsed = responseSchema.safeParse(await response.json());
      if (!parsed.success) return null;
      const raw = parsed.data.candidates[0].content.parts.filter((part) => !part.thought).map((part) => part.text ?? "").join("");
      if (!raw || raw.length > 24000) return null;
      return validateRecruitmentExtraction(JSON.parse(raw));
    } catch {
      if (attempt === 1) return null;
    }
  }
  return null;
}

export async function screenSubmittedResume(client: SupabaseClient, applicant: string, job: string) {
  const key = process.env.SUPABASE_RESUME_STORAGE_KEY;
  if (!key) return;
  const service = createServiceClient(getSupabaseConfig().url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const claim = randomUUID();
  const { data } = await service.rpc("claim_resume_screening", { candidate: applicant, target: job, claim });
  if (!data || typeof data.version !== "string" || !/^[a-f0-9]{64}$/.test(data.version)) return;
  let extracted = null;
  try {
    extracted = validateRecruitmentExtraction(data.cached);
    if (!extracted) {
      const stored = await resumeWriter()?.download(submittedResumePath(applicant, data.version), undefined, { cache: "no-store" });
      if (stored?.data && stored.data.size > 0 && stored.data.size <= resumeMaxBytes) {
        const bytes = new Uint8Array(await stored.data.arrayBuffer());
        if (createHash("sha256").update(bytes).digest("hex") === data.version && await isValidResume(bytes)) {
          extracted = await extractResume(client, applicant, data.version, bytes);
        }
      }
    }
  } finally {
    await service.rpc("finish_resume_screening", { candidate: applicant, version_key: data.version, claim, extracted });
  }
}
