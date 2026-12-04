import assert from "node:assert/strict";

const original = globalThis.fetch;
let requests = 0;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" || input instanceof URL ? new URL(input) : new URL(input.url);
  if (url.hostname !== "generativelanguage.googleapis.com") return original(input, init);
  assert.equal(url.pathname, "/v1beta/models/gemini-fixture:generateContent");
  assert.equal(new Headers(init?.headers).get("x-goog-api-key"), "gemini_fixture_key");
  const body = JSON.parse(init.body);
  const pdf = body.contents[0].parts[1].inlineData;
  assert.equal(pdf.mimeType, "application/pdf");
  assert.equal(Buffer.from(pdf.data, "base64").subarray(0, 5).toString(), "%PDF-");
  assert.equal(body.generationConfig.responseMimeType, "application/json");
  if (++requests === 1) return Response.json({}, { status: 429 });
  if (requests === 2) return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: '{"skills":42}' }] } }] });
  const text = JSON.stringify({
    skills: [{ name: "Communication", evidence: "Communicated weekly order updates." }],
    education: [{ institution: "Fictional Technical School", credential: "Diploma", field_of_study: null,
      start_date: "2023", end_date: null, evidence: "Diploma, Fictional Technical School, 2023." }],
    experience: [{ employer: "Fictional Workshop", job_title: "Workshop assistant", start_date: "2024-02-01", end_date: "2025-03-01",
      description: "Prepared weekly order updates.", skills: ["Communication"], evidence: "Workshop assistant, prepared weekly order updates." }],
    feedback: ["Describe your workshop responsibilities with a concrete example."],
  });
  return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] });
};
