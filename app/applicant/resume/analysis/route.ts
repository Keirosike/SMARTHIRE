import { z } from "zod";
import { authUrl } from "@/lib/auth/config";
import { getAccount } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { resumeBucket, resumeFilename, resumePath, resumeWriter } from "@/lib/applicant/resume-storage";
import { isValidResume, resumeMaxBytes, resumeMimeType } from "@/lib/applicant/resume-validation";
import { resumeInstructions, resumeResponseSchema, validateResumeAnalysis } from "@/lib/applicant/resume-analysis";

const headers = { "Cache-Control": "private, no-store" };
const failure = (error: string, status: number) => Response.json({ error }, { status, headers });
const output = z.object({ candidates: z.array(z.object({
  finishReason: z.literal("STOP"),
  content: z.object({ parts: z.array(z.object({ text: z.string().max(24000).optional(), thought: z.boolean().optional() })) }),
})).min(1) });

export async function POST(request: Request) {
  if (request.headers.get("origin") !== authUrl("/").origin) return failure("Request origin is not allowed.", 403);
  const client = await createClient();
  const account = await getAccount(client);
  if (account.status !== "active" || account.role !== "applicant") return failure("An active Applicant account is required.", 403);
  if (request.headers.get("X-Resume-Analysis-Consent") !== "1") return failure("Consent is required to analyze your resume.", 400);
  const key = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
  if (!key || !/^gemini-[a-z0-9.-]+$/i.test(model)) return failure("Resume analysis is unavailable.", 503);

  const id = account.user.id;
  const path = resumePath(id);
  const bucket = client.storage.from(resumeBucket);
  try {
    let { data } = await bucket.download(path, undefined, { cache: "no-store" });
    if (!data) {
      // The private object's exact visibility must be established with the user's own Storage policy.
      const visible = await bucket.list(id, { search: resumeFilename });
      if (visible.error) return failure("Resume storage is temporarily unavailable.", 503);
      if (!visible.data.some(({ name }) => name === resumeFilename)) return failure("Upload a resume PDF first.", 404);
      const reader = resumeWriter();
      if (!reader) return failure("Resume storage is temporarily unavailable.", 503);
      ({ data } = await reader.download(path, undefined, { cache: "no-store" }));
      if (!data) return failure("The saved resume is temporarily unavailable.", 503);
    }
    // Some Storage responses use a generic binary content type. Validate the actual PDF bytes.
    if (!data.size || data.size > resumeMaxBytes) return failure("Replace the resume with a readable PDF within the upload limit.", 422);
    const bytes = new Uint8Array(await data.arrayBuffer());
    if (!await isValidResume(bytes)) return failure("The saved PDF could not be read. Replace it and try again.", 422);
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: resumeInstructions }] },
        contents: [{ parts: [{ text: "Extract the evidenced qualifications." }, { inlineData: { mimeType: resumeMimeType, data: Buffer.from(bytes).toString("base64") } }] }],
        generationConfig: { maxOutputTokens: 4800, responseMimeType: "application/json", responseJsonSchema: resumeResponseSchema },
      }),
    });
    if (response.status === 429) return failure("Gemini's rate limit was reached. Try again later.", 429);
    if (!response.ok) return failure("Resume analysis is temporarily unavailable.", 502);
    const parsed = output.safeParse(await response.json());
    const raw = parsed.success ? parsed.data.candidates[0].content.parts.filter((part) => !part.thought)
      .map((part) => part.text ?? "").join("").trim() : "";
    if (!raw || raw.length > 24000) return failure("The provider did not return a complete analysis.", 502);
    const result = validateResumeAnalysis(JSON.parse(raw));
    if (!result) return failure("The provider returned an invalid analysis. You can still edit your profile manually.", 502);
    return Response.json(result, { headers });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") return failure("Resume analysis timed out. Try again.", 504);
    return failure("Resume analysis is temporarily unavailable.", 502);
  }
}
