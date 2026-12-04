"use client";

import { useActionState, useEffect, useState } from "react";
import { CodeInput } from "./CodeInput";
import { resendSignupCode, verifySignupCode } from "@/app/auth/actions";

export function VerifyEmailForm({ resendAt, serverNow }: { resendAt: number; serverNow: number }) {
  const [verification, verify, verifying] = useActionState(verifySignupCode, {});
  const [resend, sendAgain, sending] = useActionState(resendSignupCode, {});
  const [code, setCode] = useState("");
  const [now, setNow] = useState(serverNow);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const seconds = Math.max(0, Math.ceil(((resend.resendAt ?? resendAt) - now) / 1000));
  const error = verification.error;

  return (
    <>
      <form className="auth-form" action={(data) => {
        setCode("");
        verify(data);
      }}>
        <CodeInput id="signup-code" label="Verification code" code={code} onChange={setCode} error={error} focusOnMount />
        <button className="button primary" type="submit" disabled={verifying || sending}>
          {verifying ? "Verifying…" : "Verify email"}
        </button>
      </form>
      <form className="auth-resend" action={sendAgain}>
        <button className="button outline" type="submit" disabled={seconds > 0 || sending || verifying}>
          {sending ? "Sending…" : seconds > 0 ? `Resend code in ${seconds}s` : "Resend code"}
        </button>
        {resend.error && <p className="auth-error" role="alert">{resend.error}</p>}
        {resend.message && <p className="auth-notice" role="status">{resend.message}</p>}
      </form>
    </>
  );
}
