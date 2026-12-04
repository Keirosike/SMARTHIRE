"use client";

import Image from "next/image";
import { ShieldCheck } from "lucide-react";
import { controlClass } from "@/components/shared/Workspace";
import { ActionFeedback } from "@/components/shared/ActionFeedback";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

type Factor = { id: string; label: string };
type Enrollment = { id: string; qr: string; secret: string };

export function AdminMfa({ factors }: { factors: Factor[] }) {
  const router = useRouter();
  const [factorId, setFactorId] = useState(factors[0]?.id ?? "");
  const [enrollment, setEnrollment] = useState<Enrollment>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const selectedFactor = enrollment?.id ?? factorId;

  async function enroll() {
    setPending(true);
    setError("");
    try {
      const { data, error: authError } = await createClient().auth.mfa.enroll({ factorType: "totp" });
      if (authError) {
        setError("Authenticator setup is unavailable. Try again or check your project's Auth settings.");
      } else {
        const svg = data.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, "");
        setEnrollment({ id: data.id, qr: `data:image/svg+xml,${encodeURIComponent(svg)}`, secret: data.totp.secret });
      }
    } catch {
      setError("Could not connect to Auth. Try again.");
    } finally {
      setPending(false);
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem("code");
    if (!(input instanceof HTMLInputElement) || !/^\d{6}$/.test(input.value) || !selectedFactor) return;
    const code = input.value;
    input.value = "";
    setPending(true);
    setError("");
    try {
      const { error: authError } = await createClient().auth.mfa.challengeAndVerify({ factorId: selectedFactor, code });
      if (authError) setError("The code could not be verified. Try a fresh code from your authenticator.");
      else {
        setEnrollment(undefined);
        router.refresh();
      }
    } catch {
      setError("Could not connect to Auth. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card max-w-xl space-y-4 border-t-4 border-t-blue-800" aria-labelledby="admin-mfa-heading" aria-busy={pending}>
      <h2 id="admin-mfa-heading" className="flex items-center gap-2 text-xl font-bold"><ShieldCheck aria-hidden="true" className="shrink-0 text-blue-800" />Verify your authenticator</h2>
      <p>Two-factor authentication is required to view monitoring data and manage accounts.</p>
      {!selectedFactor ? (
        <button className="button primary" type="button" onClick={enroll} disabled={pending}>
          {pending ? "Setting up…" : "Set up an authenticator"}
        </button>
      ) : (
        <form method="post" onSubmit={verify} className="grid gap-3">
          {enrollment ? (
            <div className="space-y-2">
              <p>Scan this code with your authenticator app, then enter the six-digit code it generates.</p>
              <Image src={enrollment.qr} alt="Authenticator setup QR code" width={180} height={180} unoptimized />
              <details className="break-all text-sm">
                <summary className="cursor-pointer font-semibold">Enter a setup key instead</summary>
                <p><code>{enrollment.secret}</code></p>
              </details>
            </div>
          ) : factors.length > 1 && (
            <label className="grid gap-1 text-sm font-semibold">
              Authenticator
              <select value={factorId} onChange={(event) => setFactorId(event.target.value)}
                className={controlClass} disabled={pending}>
                {factors.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
          )}
          <label className="grid gap-1 text-sm font-semibold">
            Authenticator code
            <input name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
              required disabled={pending} className="min-h-11 w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <button className="button primary justify-self-start" disabled={pending}>{pending ? "Verifying…" : "Verify code"}</button>
        </form>
      )}
      {error && <ActionFeedback error>{error}</ActionFeedback>}
    </section>
  );
}
