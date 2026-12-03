"use client";

import { useState, type FormEvent } from "react";
import { SuggestedSkills } from "./SuggestedSkills";

export function ResumeAnalysis({ savedSkills }: { savedSkills: string[] }) {
  const [analysis, setAnalysis] = useState<{ skills: string[]; feedback: string[] }>();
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
      if (response.ok) setAnalysis(result);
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
        <p className="text-sm">Use a fictional PDF for this Gemini test. The extracted skills and suggestions appear on this page for you to review.</p>
        <label className="flex min-h-11 items-start gap-2 text-sm">
          <input type="checkbox" required className="mt-1 shrink-0" disabled={pending} />
          <span>I confirm this PDF contains fictional information and agree to send it to Google Gemini for feedback.</span>
        </label>
        <button className="button outline justify-self-start" disabled={pending}>{pending ? "Analyzing…" : "Analyze resume"}</button>
        {error && <p className="auth-error text-sm" role="alert">{error}</p>}
      </form>
      {analysis && <div className="my-3 space-y-2 break-words rounded-lg bg-blue-50 p-3 text-sm" role="status">
          <p><strong>Skills found:</strong> {analysis.skills.join(", ") || "None found"}</p>
          <p className="font-semibold">Suggestions</p>
          <ul className="list-disc space-y-1 pl-5">
            {analysis.feedback.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
      </div>}
      {!!analysis?.skills.length && <SuggestedSkills savedNames={savedSkills} extracted={analysis.skills} />}
    </details>
  );
}
