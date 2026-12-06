import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { readOwnedResume, resumeWriter, resumeServiceClient, submittedResumePath } from "@/lib/applicant/resume-storage";
import { isValidResume, resumeMaxBytes, resumeMimeType } from "@/lib/applicant/resume-validation";
import { recruitmentInstructions, recruitmentOutputTokens, recruitmentSchema, validateRecruitmentExtraction } from "@/lib/applicant/resume-analysis";
import { resumeScreeningMode } from "@/lib/jobs/screening-config";

const maxExtractionCharacters = 128_000;
const responseSchema = z.object({ candidates: z.array(z.object({
  finishReason: z.literal("STOP"),
  content: z.object({ parts: z.array(z.object({ text: z.string().max(maxExtractionCharacters).optional(), thought: z.boolean().optional() })) }),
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

type Extraction = NonNullable<ReturnType<typeof validateRecruitmentExtraction>>;
type Result = { outcome: "completed"; extracted: Extraction } |
  { outcome: "provider_quota" | "temporary" | "budget" | "invalid" | "unavailable"; delay?: number };

async function extractResume(bytes: Uint8Array): Promise<Result> {
  const key = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
  if (!key || !/^gemini-[a-z0-9.-]+$/i.test(model)) return { outcome: "unavailable" };
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      signal: AbortSignal.timeout(25000), cache: "no-store",
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: recruitmentInstructions }] },
        contents: [{ parts: [{ text: "Extract the evidenced qualifications." }, { inlineData: { mimeType: resumeMimeType, data: Buffer.from(bytes).toString("base64") } }] }],
        generationConfig: { maxOutputTokens: recruitmentOutputTokens, responseMimeType: "application/json", responseJsonSchema: recruitmentSchema },
      }),
    });
    const outcome = response.status === 429 ? "provider_quota" : response.status >= 500 ? "temporary" : null;
    if (outcome) {
      const header = response.headers.get("retry-after");
      const seconds = header && /^\d+$/.test(header) ? Number(header) : Math.ceil((Date.parse(header ?? "") - Date.now()) / 1000);
      return { outcome, delay: Number.isFinite(seconds) ? Math.min(86400, Math.max(0, seconds)) : outcome === "provider_quota" ? 600 : 60 };
    }
    if (!response.ok) return { outcome: "unavailable" };
    const parsed = responseSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) return { outcome: "invalid" };
    const raw = parsed.data.candidates[0].content.parts.filter((part) => !part.thought).map((part) => part.text ?? "").join("");
    const json = z.string().min(1).max(maxExtractionCharacters).transform((value, context) => {
      try { return JSON.parse(value) as unknown; } catch {
        context.addIssue({ code: "custom", message: "Invalid JSON" });
        return z.NEVER;
      }
    }).safeParse(raw);
    const extracted = json.success ? validateRecruitmentExtraction(json.data) : null;
    return extracted ? { outcome: "completed", extracted } : { outcome: "invalid" };
  } catch {
    return { outcome: "temporary", delay: 60 };
  }
}

const claimSchema = z.object({ applicant: z.uuid(), version: z.string().regex(/^[a-f0-9]{64}$/), cached: z.unknown() });

export async function screenQueuedResume(applicant?: string, job?: string) {
  if (resumeScreeningMode() === "disabled") return false;
  const service = resumeServiceClient();
  if (!service) throw new Error("Screening service unavailable");
  const token = randomUUID();
  const { data, error } = await service.rpc("claim_queued_screening", {
    token, requested_candidate: applicant ?? null, requested_job: job ?? null,
  });
  if (error) throw new Error("Screening claim failed");
  if (data === null) return false;
  const { applicant: candidate, version, cached } = claimSchema.parse(data);
  const args = { candidate, version_key: version, token };
  const validated = validateRecruitmentExtraction(cached);
  let result: Result = validated ? { outcome: "completed", extracted: validated } : { outcome: "temporary" };
  if (!validated) {
    try {
      const stored = await resumeWriter()?.download(submittedResumePath(candidate, version), undefined, { cache: "no-store" });
      if (stored?.data && stored.data.size <= resumeMaxBytes) {
        const bytes = new Uint8Array(await stored.data.arrayBuffer());
        if (createHash("sha256").update(bytes).digest("hex") !== version || !await isValidResume(bytes)) result = { outcome: "invalid" };
        else {
          const budget = await service.rpc("reserve_screening_request", args);
          if (budget.data === "allowed" && !budget.error) result = await extractResume(bytes);
          else if (budget.data === "limited") result = { outcome: "budget", delay: 600 };
          else if (budget.data === "denied") result = { outcome: "unavailable" };
        }
      }
    } catch {
      result = { outcome: "temporary" };
    }
  }
  const settled = await service.rpc("settle_queued_screening", {
    ...args, outcome: result.outcome, extracted: result.outcome === "completed" ? result.extracted : null,
    retry_seconds: "delay" in result ? result.delay ?? 0 : 0,
  });
  if (settled.error) throw new Error("Screening settlement failed");
  return true;
}
