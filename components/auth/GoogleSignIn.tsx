"use client";

import { useActionState } from "react";
import Image from "next/image";
import { startGoogle } from "@/app/auth/actions";

export function GoogleSignIn() {
  const [state, submit, pending] = useActionState(startGoogle, {});
  return (
    <div className="auth-provider">
      <form action={submit}>
        <button type="submit" className="button outline" disabled={pending}>
          <Image src="/logos/google-g.png" alt="" width={200} height={204} unoptimized />
          {pending ? "Connecting to Google…" : "Continue with Google"}
        </button>
        {state.error && <p className="auth-error" role="alert">{state.error}</p>}
      </form>
      <p className="auth-divider"><span>or use email</span></p>
    </div>
  );
}
