"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { ActionFeedback, SuccessToast } from "@/components/shared/ActionFeedback";
import { UploadField } from "@/components/shared/UploadField";
import { ResumeAnalysis } from "./ResumeAnalysis";

export function ResumeSection({ hasResume, storageAvailable, uploadMaxBytes, analysisAvailable = false, savedSkills = [] }: {
  hasResume: boolean;
  storageAvailable: boolean;
  uploadMaxBytes: number;
  analysisAvailable?: boolean;
  savedSkills?: string[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState<"upload" | "remove">();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const uploadLimit = uploadMaxBytes / (1024 * 1024);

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
    if (file.size > uploadMaxBytes) {
      setStatus("");
      setError("Use a PDF up to " + uploadLimit + " MiB.");
      return;
    }
    if (await changeResume(file)) form.reset();
  }

  return (
    <section id="resume" className="card space-y-4" aria-labelledby="resume-title" aria-busy={!!pending}>
      <h2 id="resume-title" className="text-xl font-bold">Resume</h2>
      {!storageAvailable ? <p role="status">Resume storage is temporarily unavailable.</p> : (
        <>
          <p>Upload one PDF up to {uploadLimit} MiB. Uploading a new file replaces your current resume.</p>
          {hasResume && (
            <div className="flex flex-wrap items-center gap-3">
              <a className="button outline" href="/applicant/resume?view=1" target="_blank" rel="noopener noreferrer">Preview PDF</a>
              <a className="button outline" href="/applicant/resume">Download resume</a>
              <button className="button outline" type="button" disabled={!!pending}
                onClick={() => setConfirmRemove(true)}>
                {pending === "remove" ? "Removing…" : "Remove resume"}
              </button>
            </div>
          )}
          <form onSubmit={upload} className="flex flex-wrap items-end gap-3">
            <UploadField label="Choose a PDF" name="resume" accept=".pdf,application/pdf" disabled={!!pending} />
            <button className="button primary" disabled={!!pending}>
              {pending === "upload" ? "Uploading…" : hasResume ? "Replace resume" : "Upload resume"}
            </button>
          </form>
          {hasResume && analysisAvailable && <ResumeAnalysis savedSkills={savedSkills} />}
        </>
      )}
      {error && <ActionFeedback error>{error}</ActionFeedback>}
      {status && <SuccessToast onDismiss={() => setStatus("")}>{status}</SuccessToast>}
      {confirmRemove && <ConfirmationDialog title="Remove your resume?" description="Employers you shared it with will lose access to the current PDF."
        confirmLabel="Remove resume" onClose={() => setConfirmRemove(false)} onConfirm={() => { setConfirmRemove(false); void changeResume(); }} />}
    </section>
  );
}
