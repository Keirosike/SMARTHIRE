"use client";

import { useState, type FormEvent } from "react";
import { SuggestedSkills } from "./SuggestedSkills";
import { ProfileForm, type ProfileField } from "./ProfileForm";
import { saveEntry } from "@/app/applicant/actions";
import { controlClass } from "@/components/shared/Workspace";
import type { ResumeAnalysisResult } from "@/lib/applicant/resume-analysis";

const dateFields: ProfileField[] = [
  { name: "start_date", label: "Start date", type: "date", required: true },
  { name: "end_date", label: "End date", type: "date" },
];
const educationFields: ProfileField[] = [
  { name: "institution", label: "Institution", required: true, maxLength: 160 },
  { name: "credential", label: "Degree or credential", required: true, maxLength: 160 },
  { name: "field_of_study", label: "Field of study", maxLength: 160 },
  ...dateFields,
];
const experienceFields: ProfileField[] = [
  { name: "employer", label: "Employer", required: true, maxLength: 160 },
  { name: "job_title", label: "Position", required: true, maxLength: 160 },
  { name: "description", label: "Responsibilities", type: "textarea", maxLength: 2000 },
  ...dateFields,
];

export function ResumeAnalysis({ savedSkills }: { savedSkills: string[] }) {
  const [analysis, setAnalysis] = useState<ResumeAnalysisResult>();
  const [skillEdits, setSkillEdits] = useState<string[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setAnalysis(undefined);
    setError("");
    try {
      const response = await fetch("/applicant/resume/analysis", {
        method: "POST", headers: { "X-Resume-Analysis-Consent": "1" },
      });
      const result = await response.json();
      if (response.ok) {
        const reviewed = result as ResumeAnalysisResult;
        setAnalysis(reviewed);
        setSkillEdits(reviewed.skills.map(({ name }) => name));
        setDismissed([]);
      }
      else setError(result.error ?? "Resume analysis could not be completed.");
    } catch {
      setError("Resume analysis could not be completed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="rounded-lg border border-slate-200 p-3">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">Get AI resume feedback</summary>
      <form onSubmit={analyze} className="grid min-w-0 gap-3" aria-busy={pending}>
        <p className="text-sm">Use a fictional PDF for this Gemini test. Review the extracted qualifications and supporting excerpts before adding entries to your profile.</p>
        <label className="flex min-h-11 items-start gap-2 text-sm">
          <input type="checkbox" required className="mt-1 shrink-0" disabled={pending} />
          <span>I confirm this PDF contains fictional information and agree to send it to Google Gemini for feedback.</span>
        </label>
        <button className="button outline justify-self-start" disabled={pending}>{pending ? "Analyzing…" : "Analyze resume"}</button>
        {error && <p className="auth-error text-sm" role="alert">{error}</p>}
      </form>
      {analysis && <div className="my-3 space-y-2 break-words rounded-lg bg-blue-50 p-3 text-sm" role="status">
          <p><strong>Skills found:</strong> {analysis.skills.map(({ name }) => name).join(", ") || "None found"}</p>
          <p className="font-semibold">Suggestions</p>
          <ul className="list-disc space-y-1 pl-5">
            {analysis.feedback.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
      </div>}
      {!!analysis?.skills.length && <>
        <details className="my-3 rounded-md border border-slate-200 p-3">
          <summary className="min-h-11 cursor-pointer font-semibold">Edit skill suggestions and view evidence</summary>
          {analysis.skills.map(({ evidence }, index) => <label key={index} className="mb-3 grid gap-1 text-sm">
            Suggested skill {index + 1}
            <input className={controlClass} maxLength={80} value={skillEdits[index] ?? ""}
              onChange={(event) => setSkillEdits((values) => values.map((value, i) => i === index ? event.target.value : value))} />
            <span className="muted">Resume evidence · {evidence}</span>
          </label>)}
        </details>
        <SuggestedSkills savedNames={savedSkills} extracted={skillEdits.map((value) => value.trim()).filter(Boolean)} />
      </>}
      {analysis && (["education", "experience"] as const).map((kind) => (
        <section className="my-4 space-y-3" key={kind}>
          <h3 className="font-semibold">{kind === "education" ? "Extracted education" : "Extracted work experience"}</h3>
          {!analysis[kind].length && <p className="text-sm">No entries found.</p>}
          {analysis[kind].map((entry, index) => {
            const key = kind + index;
            if (dismissed.includes(key)) return null;
            const { evidence, ...fields } = entry;
            const { start_date, end_date } = fields;
            const displayDate = (value: string | null) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
            const values = { ...Object.fromEntries(Object.entries(fields).filter(([, value]) => typeof value === "string")),
              start_date: displayDate(start_date), end_date: displayDate(end_date) };
            return <details className="rounded-md border border-slate-200 p-3" key={key}>
              <summary className="min-h-11 cursor-pointer font-semibold">{("institution" in entry ? entry.institution : entry.job_title) || "Review entry"}</summary>
              <div className="space-y-3">
                <p className="muted text-sm">Resume evidence · {evidence}</p>
                <p className="muted text-sm">Extracted dates · {start_date ?? "Start unstated"} to {end_date ?? "End unstated"}. Confirm complete dates before saving.</p>
                {"skills" in entry && entry.skills.length > 0 && <p className="muted text-sm">Relevant skills · {entry.skills.join(", ")}</p>}
                <ProfileForm action={saveEntry.bind(null, kind, undefined)} fields={kind === "education" ? educationFields : experienceFields}
                  values={values} lockOnSave label={kind === "education" ? "Approve and save education" : "Approve and save experience"} />
                <button className="button outline" type="button" onClick={() => setDismissed((items) => [...items, key])}>Dismiss suggestion</button>
              </div>
            </details>;
          })}
        </section>
      ))}
    </details>
  );
}
