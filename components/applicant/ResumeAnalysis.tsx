"use client";

import { useState, type FormEvent } from "react";

export function ResumeAnalysis() {
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setFeedback("");
    setError("");
    try {
      const response = await fetch("/applicant/resume/analysis", {
        method: "POST", headers: { "X-Resume-Analysis-Consent": "1" },
      });
      const result = await response.json();
      if (response.ok) setFeedback(result.feedback);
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
        <p className="text-sm">Google Gemini processes your stored PDF and returns suggestions for you. SmartHire keeps the feedback on this page and does not share it with employers.</p>
        <label className="flex min-h-11 items-start gap-2 text-sm">
          <input type="checkbox" required className="mt-1 shrink-0" disabled={pending} />
          <span>I agree to send my resume PDF to Google Gemini for feedback.</span>
        </label>
        <button className="button outline justify-self-start" disabled={pending}>{pending ? "Analyzing…" : "Analyze resume"}</button>
        {error && <p className="auth-error text-sm" role="alert">{error}</p>}
        {feedback && <p className="whitespace-pre-wrap break-words rounded-lg bg-blue-50 p-3 text-sm" role="status">{feedback}</p>}
      </form>
    </details>
  );
}
