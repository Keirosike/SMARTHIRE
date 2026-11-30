"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { UploadField } from "@/components/shared/UploadField";
import type { Verification } from "@/lib/employer/company";

export function EvidenceLinks({ submission }: { submission: Verification }) {
  const base = "/company-verification/documents/" + submission.id + "/";
  return (
    <div className="flex flex-wrap gap-2">
      <a className="button outline" href={base + "registration"}>Download registration PDF</a>
      {submission.has_permit && <a className="button outline" href={base + "permit"}>Download business permit</a>}
    </div>
  );
}

export function VerificationForm({ latest, stale, profileComplete, registrationType, combinedLimit }: {
  latest?: Verification | null;
  stale: boolean;
  profileComplete: boolean;
  registrationType: "DTI" | "SEC";
  combinedLimit?: number;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [replace, setReplace] = useState(false);
  const showForm = profileComplete && !submitted && latest?.status !== "pending" &&
    (latest?.status !== "verified" || stale || replace);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (combinedLimit && Array.from(form.values()).reduce((total, value) =>
      total + (value instanceof File ? value.size : 0), 0) > combinedLimit) {
      setError("The PDFs must total at most 4 MiB.");
      return;
    }
    setError("");
    setPending(true);
    try {
      const response = await fetch("/employer/verification", { method: "POST", body: form });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error ?? "The documents could not be submitted. Try again.");
        return;
      }
      setSubmitted(true);
      router.refresh();
    } catch {
      setError("The documents could not be submitted. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      {latest && <div className="grid min-w-0 grid-cols-1 gap-2 rounded-lg bg-blue-50 p-4 text-sm">
        <p className="font-semibold">Status: {latest.status === "verified" && stale ? "Resubmission needed" : latest.status}</p>
        <p className="[overflow-wrap:anywhere]">{latest.registration_type} registration {latest.registration_number}</p>
        {latest.rejection_reason && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">Rejection reason: {latest.rejection_reason}</p>}
        {latest.status === "pending" && stale && <p>The company name or type changed. An Admin must close the pending review before you can resubmit.</p>}
        <EvidenceLinks submission={latest} />
      </div>}
      {submitted && latest?.status !== "pending" && <p role="status">Submitted for Admin review.</p>}
      {!profileComplete && <p>Complete the first three steps before submitting verification.</p>}
      {latest?.status === "verified" && !stale && !replace && !submitted && profileComplete &&
        <button type="button" className="button outline justify-self-start" onClick={() => setReplace(true)}>Submit updated documents</button>}
      {showForm && <form className="grid min-w-0 gap-4" onSubmit={submit} aria-busy={pending}>
        <p className="text-sm">Upload a {registrationType} registration PDF and an optional business permit. {combinedLimit ?
          "The PDFs can be up to 4 MiB combined." : "Each PDF can be up to 5 MiB."}</p>
        {latest?.status === "verified" && <p className="text-sm">Submitting updated documents sends the company back to pending review.</p>}
        <fieldset disabled={pending} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1 text-sm font-semibold">Business registration type
            <select name="registration_type" className="min-h-11 min-w-0 rounded-lg border border-slate-300 bg-white px-3">
              <option>{registrationType}</option>
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold">Business registration number
            <input name="registration_number" required maxLength={80} defaultValue={latest?.registration_number}
              className="min-h-11 min-w-0 rounded-lg border border-slate-300 bg-white px-3" />
          </label>
          <UploadField label={registrationType + " registration document (PDF)"} name="registration" accept="application/pdf" />
          <UploadField label="Business permit (optional PDF)" name="permit" accept="application/pdf" required={false} />
        </fieldset>
        <button className="button primary justify-self-start" disabled={pending}>
          {pending ? "Submitting…" : latest ? "Resubmit for verification" : "Submit for verification"}
        </button>
        {error && <p role="alert" className="auth-error">{error}</p>}
      </form>}
    </div>
  );
}
