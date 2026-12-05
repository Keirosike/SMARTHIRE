import assert from "node:assert/strict";
import { test } from "node:test";
import { PDFDocument } from "pdf-lib";
import { hasPdfHeader, isValidResume, resumeMaxBytes } from "../lib/applicant/resume-validation.ts";
import { validateRecruitmentExtraction, validateResumeAnalysis } from "../lib/applicant/resume-analysis.ts";
import { readUpload } from "../lib/http/read-upload.ts";

test("uploaded bytes are bounded, including requests without a content-length header", async () => {
  assert.deepEqual(await readUpload(new Request("http://localhost", { method: "POST", body: "PDF" }), 3), Buffer.from("PDF"));
  assert.equal(await readUpload(new Request("http://localhost", { method: "POST", body: "PDF!" }), 3), null);
});

test("automatic screening accepts sparse evidence and keeps ambiguous dates out of scoring", () => {
  const result = { skills: [], certifications: [], projects: [], experience: [], education: [{
    institution: "Fictional School", credential: null, field_of_study: null, start_date: "2023-08", end_date: "2024",
    evidence: "Started August 2023, completed 2024.",
  }] };
  const valid = validateRecruitmentExtraction(result);
  assert.ok(valid);
  assert.equal(valid.education[0].start_date, null);
  assert.equal(valid.education[0].end_date, null);
  assert.equal(validateRecruitmentExtraction({ ...result, projects: [{ name: "Unsupported claim" }] }), null);
});

test("valid PDF bytes can have binary Storage metadata", async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  const bytes = await pdf.save();
  assert.ok(await isValidResume(bytes));
  assert.ok(await hasPdfHeader(new Blob([bytes], { type: "application/octet-stream" })));
  assert.equal(await hasPdfHeader(new Blob(["not a PDF"], { type: "application/pdf" })), false);
  assert.equal(await isValidResume(bytes.subarray(0, 20)), false);
  assert.equal(await isValidResume(new Uint8Array(resumeMaxBytes + 1)), false);
});

test("screening handles ambiguous years and rejects invalid provider shapes", () => {
  const result = { skills: [], experience: [], feedback: ["Add a clearer example."], education: [{
    institution: "Fictional School", credential: null, field_of_study: null, start_date: null, end_date: "2023",
    evidence: "Fictional School, 2023.",
  }] };
  assert.equal(validateResumeAnalysis(result)?.education[0].end_date, null);
  assert.equal(validateResumeAnalysis({ ...result, feedback: [] }), null);
  assert.equal(validateResumeAnalysis({ ...result, skills: [42] }), null);
});
