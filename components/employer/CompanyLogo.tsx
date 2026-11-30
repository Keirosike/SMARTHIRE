"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { UploadField } from "@/components/shared/UploadField";

export function CompanyLogo({ hasLogo, canEdit, storageAvailable }: {
  hasLogo: boolean;
  canEdit: boolean;
  storageAvailable: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ text: string; error?: boolean }>();
  const [revision, setRevision] = useState(0);

  async function changeLogo(file?: File) {
    setPending(true);
    setStatus(undefined);
    try {
      const response = await fetch("/employer/logo", file
        ? { method: "POST", body: file, headers: { "Content-Type": file.type } }
        : { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setStatus({ text: data?.error ?? "The logo could not be updated.", error: true });
        return false;
      }
      setStatus({ text: file ? "Logo saved." : "Logo removed." });
      setRevision((value) => value + 1);
      router.refresh();
      return true;
    } catch {
      setStatus({ text: "Could not connect. Try again.", error: true });
      return false;
    } finally {
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("logo");
    if (file instanceof File && file.size && await changeLogo(file)) form.reset();
  }

  return (
    <section className="card space-y-3" aria-labelledby="company-logo-heading" aria-busy={pending}>
      <h2 id="company-logo-heading" className="text-xl font-bold">Company logo <span className="muted text-sm font-normal">(optional)</span></h2>
      {hasLogo && <Image width={112} height={112} alt="Company logo" src={`/employer/logo?v=${revision}`}
        unoptimized className="h-28 w-28 rounded-xl border border-slate-200 object-contain p-2" />}
      {!storageAvailable && <p role="status">Logo storage is temporarily unavailable.</p>}
      {storageAvailable && canEdit && (
        <>
          <form method="post" onSubmit={submit} className="flex flex-wrap items-end gap-3">
            <UploadField label="Choose a PNG, JPEG, or WebP up to 2 MiB" name="logo"
              accept="image/png,image/jpeg,image/webp" disabled={pending} />
            <button className="button primary" disabled={pending}>{pending ? "Saving…" : hasLogo ? "Replace logo" : "Upload logo"}</button>
          </form>
          {hasLogo && <button className="button outline" type="button" disabled={pending}
            onClick={() => { if (window.confirm("Remove the company logo?")) void changeLogo(); }}>Remove logo</button>}
        </>
      )}
      {status && <p role={status.error ? "alert" : "status"} className={status.error ? "auth-error text-sm" : "text-sm"}>{status.text}</p>}
    </section>
  );
}
