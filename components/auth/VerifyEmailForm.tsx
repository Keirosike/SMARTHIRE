"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { resendSignupCode, verifySignupCode } from "@/app/auth/actions";

export function VerifyEmailForm({ resendAt, serverNow }: { resendAt: number; serverNow: number }) {
  const [verification, verify, verifying] = useActionState(verifySignupCode, {});
  const [resend, sendAgain, sending] = useActionState(resendSignupCode, {});
  const [code, setCode] = useState("");
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [now, setNow] = useState(serverNow);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus();
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const seconds = Math.max(0, Math.ceil(((resend.resendAt ?? resendAt) - now) / 1000));
  const error = verification.error;

  return (
    <>
      <form className="auth-form" action={(data) => {
        setCode("");
        setSelection({ start: 0, end: 0 });
        verify(data);
      }}>
        <div className="auth-field">
          <label htmlFor="signup-code">Verification code</label>
          <div className="auth-code-entry">
            <input
              ref={input}
              id="signup-code"
              className="auth-code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              onSelect={(event) => {
                const field = event.currentTarget;
                setSelection({ start: field.selectionStart ?? 0, end: field.selectionEnd ?? 0 });
              }}
              onPaste={(event) => {
                event.preventDefault();
                const digits = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
                if (digits) {
                  setCode(digits);
                  setSelection({ start: digits.length, end: digits.length });
                }
              }}
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "code-error" : undefined}
            />
            <div className="auth-code-slots" aria-hidden="true">
              {Array.from({ length: 6 }, (_, index) => (
                <span key={index} data-active={
                  selection.start === selection.end
                    ? index === Math.min(selection.start, 5)
                    : index >= selection.start && index < selection.end
                }>{code[index] ?? ""}</span>
              ))}
            </div>
          </div>
          {error && <p id="code-error" className="auth-error" role="alert">{error}</p>}
        </div>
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
