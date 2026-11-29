"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function ResumeSection({ hasResume, storageAvailable }: { hasResume: boolean; storageAvailable: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState<"upload" | "remove">();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function changeResume(file?: File) {
    setPending(file ? "upload" : "remove");
    setError("");
    setStatus("");
    try {
      const response = await fetch("/applicant/resume", file
        ? { method: "POST", headers: { "Content-Type": "application/pdf" }, body: file }
        : { method: "DELETE" });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error ?? "Resume could not be updated. Try again.");
        return false;
      }
      setStatus(file ? "Resume saved." : "Resume removed.");
      router.refresh();
      return true;
    } catch {
      setError("Could not connect. Try again.");
      return false;
    } finally {
      setPending(undefined);
    }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("resume");
    if (!(file instanceof File) || !file.size || !file.name.toLowerCase().endsWith(".pdf")) {
      setStatus("");
      setError("Choose a PDF file.");
      return;
    }
    if (await changeResume(file)) form.reset();
  }

  return (
    <section id="resume" className="card space-y-4" aria-labelledby="resume-title" aria-busy={!!pending}>
      <h2 id="resume-title" className="text-xl font-bold">Resume</h2>
      {!storageAvailable ? <p role="status">Resume storage is temporarily unavailable.</p> : (
        <>
          <p>Upload one PDF up to 5 MiB. Uploading a new file replaces your current resume.</p>
          {hasResume && (
            <div className="flex flex-wrap items-center gap-3">
              <a className="button outline" href="/applicant/resume">Download resume</a>
              <button className="button outline" type="button" disabled={!!pending}
                onClick={() => { if (window.confirm("Remove your current resume?")) void changeResume(); }}>
                {pending === "remove" ? "Removing…" : "Remove resume"}
              </button>
            </div>
          )}
          <form onSubmit={upload} className="flex flex-wrap items-end gap-3">
            <label className="grid min-w-0 max-w-full gap-1 text-sm font-semibold">
              <span>Choose a PDF</span>
              <input type="file" name="resume" accept=".pdf,application/pdf" required disabled={!!pending} className="max-w-full text-sm" />
            </label>
            <button className="button primary" disabled={!!pending}>
              {pending === "upload" ? "Uploading…" : hasResume ? "Replace resume" : "Upload resume"}
            </button>
          </form>
        </>
      )}
      {error && <div className="auth-error text-sm" role="alert">{error}</div>}
      {status && <div className="muted text-sm" role="status">{status}</div>}
    </section>
  );
}
