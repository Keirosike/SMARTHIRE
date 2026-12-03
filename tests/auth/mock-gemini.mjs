import assert from "node:assert/strict";

const original = globalThis.fetch;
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
  const text = JSON.stringify({ skills: ["Communication"], feedback: ["Describe your workshop responsibilities with a concrete example."] });
  return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] });
};
