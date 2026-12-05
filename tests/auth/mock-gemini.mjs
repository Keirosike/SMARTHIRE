import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";

const original = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" || input instanceof URL ? new URL(input) : new URL(input.url);
  if (url.hostname !== "generativelanguage.googleapis.com") return original(input, init);
  assert.equal(url.pathname, "/v1beta/models/gemini-fixture:generateContent");
  assert.equal(new Headers(init?.headers).get("x-goog-api-key"), "gemini_fixture_key");
  const body = JSON.parse(init.body);
  const pdf = body.contents[0].parts[1].inlineData;
  assert.equal(pdf.mimeType, "application/pdf");
  const bytes = Buffer.from(pdf.data, "base64");
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  assert.equal(body.generationConfig.responseMimeType, "application/json");
  if ((await PDFDocument.load(bytes)).getTitle() === "Fictional quota test") return Response.json({}, { status: 429 });
  const text = JSON.stringify({
    skills: [{ name: "Communication", evidence: "Communicated weekly order updates." }],
    education: [{ institution: "Fictional Technical School", credential: "Diploma", field_of_study: null,
      start_date: "2023", end_date: null, evidence: "Diploma, Fictional Technical School, 2023." }],
    experience: [{ employer: "Fictional Workshop", job_title: "Workshop assistant", start_date: "2024-02-01", end_date: "2025-03-01",
      description: "Prepared weekly order updates.", skills: ["Communication"], evidence: "Workshop assistant, prepared weekly order updates." }],
    certifications: [], projects: [],
  });
  return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] });
};
