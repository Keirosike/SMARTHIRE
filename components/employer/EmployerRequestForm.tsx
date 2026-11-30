"use client";

import { useActionState } from "react";
import { submitEmployerRequest } from "@/app/employer-registration/actions";

export function EmployerRequestForm() {
  const [state, action, pending] = useActionState(submitEmployerRequest, {});
  return (
    <form action={action} className="mt-5 grid gap-4 text-left">
      <label className="grid gap-1 text-sm font-semibold">
        Company name
        <input name="companyName" required maxLength={200} className="min-h-11 rounded-lg border border-slate-300 px-3 py-2" />
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input className="mt-1" name="acknowledgement" type="checkbox" required />
        <span>I understand that approval changes my platform role from Applicant to Employer and restricts access to my Applicant profile.</span>
      </label>
      <button className="button primary" disabled={pending}>{pending ? "Submitting…" : "Submit Employer request"}</button>
      {state.error && <p role="alert" className="auth-error text-sm">{state.error}</p>}
    </form>
  );
}
