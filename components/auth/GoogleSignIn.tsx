"use client";

import { useActionState } from "react";
import Image from "next/image";
import { startEmployerGoogle, startGoogle } from "@/app/auth/actions";

export function GoogleSignIn({ employer = false, showDivider = true }: { employer?: boolean; showDivider?: boolean }) {
  const [state, submit, pending] = useActionState(employer ? startEmployerGoogle : startGoogle, {});
  return (
    <div className="auth-provider">
      <form action={submit}>
        <button type="submit" className="button outline" disabled={pending}>
          <Image src="/logos/google-g.png" alt="" width={200} height={204} unoptimized />
          {pending ? "Connecting to Google…" : "Continue with Google"}
        </button>
        {state.error && <p className="auth-error" role="alert">{state.error}</p>}
      </form>
      {showDivider && <p className="auth-divider"><span>or use email</span></p>}
    </div>
  );
}
