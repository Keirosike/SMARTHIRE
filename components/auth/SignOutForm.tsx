"use client";

import { useActionState } from "react";
import { logout } from "@/app/auth/actions";

export function SignOutForm() {
  const [state, action, pending] = useActionState(logout, {});
  return (
    <form action={action}>
      <button type="submit" className="button outline" disabled={pending}>{pending ? "Signing out…" : "Sign out"}</button>
      {state.error && <p role="alert" className="auth-error">{state.error}</p>}
    </form>
  );
}
