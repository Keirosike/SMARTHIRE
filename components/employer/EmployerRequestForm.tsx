"use client";

import { useActionState } from "react";
import { enrollEmployer } from "@/app/employer-registration/actions";

export function EmployerRequestForm() {
  const [state, action, pending] = useActionState(enrollEmployer, {});
  return (
    <form action={action} className="mt-5 grid gap-4 text-left">
      <label className="flex items-start gap-2 text-sm">
        <input className="mt-1" name="acknowledgement" type="checkbox" required />
        <span>I understand that continuing changes my platform role from Applicant to Employer and restricts access to my Applicant profile.</span>
      </label>
      <button className="button primary" disabled={pending}>{pending ? "Opening dashboard…" : "Continue as Employer"}</button>
      {state.error && <p role="alert" className="auth-error text-sm">{state.error}</p>}
    </form>
  );
}
