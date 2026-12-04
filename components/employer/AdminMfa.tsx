"use client";

import Image from "next/image";
import { controlClass } from "@/components/shared/Workspace";
import { ActionFeedback } from "@/components/shared/ActionFeedback";
import { CodeInput } from "@/components/auth/CodeInput";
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
  const [code, setCode] = useState("");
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
    if (!/^\d{6}$/.test(code) || !selectedFactor || pending) return;
    setCode("");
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
    <div className="mt-5 space-y-4" aria-busy={pending}>
      {!selectedFactor ? (
        <button className="button primary w-full" type="button" onClick={enroll} disabled={pending}>
          {pending ? "Setting up…" : "Set up an authenticator"}
        </button>
      ) : (
        <form method="post" onSubmit={verify} className="grid gap-3">
          {enrollment ? (
            <div className="space-y-2">
              <p>Scan this code with your authenticator app, then enter the six-digit code it generates.</p>
              <Image src={enrollment.qr} alt="Authenticator setup QR code" width={180} height={180} className="mx-auto h-auto max-w-full" unoptimized />
              <details className="break-all text-sm">
                <summary className="cursor-pointer font-semibold">Enter a setup key instead</summary>
                <p><code>{enrollment.secret}</code></p>
              </details>
            </div>
          ) : factors.length > 1 && (
            <label className="grid gap-1 text-sm font-semibold">
              Authenticator
              <select value={factorId} onChange={(event) => { setFactorId(event.target.value); setCode(""); setError(""); }}
                className={controlClass} disabled={pending}>
                {factors.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
          )}
          <CodeInput id="authenticator-code" label="Authenticator code" code={code} onChange={setCode}
            error={error || undefined} disabled={pending} />
          <button className="button primary" disabled={pending}>{pending ? "Verifying…" : "Verify code"}</button>
        </form>
      )}
      {!selectedFactor && error && <ActionFeedback error>{error}</ActionFeedback>}
    </div>
  );
}
