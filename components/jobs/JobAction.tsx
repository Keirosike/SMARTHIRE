"use client";

import { useActionState, type ReactNode } from "react";
import type { ProfileFormState } from "@/lib/applicant/profile";

export function JobAction({ action, label, success, children }: {
  action: (state: ProfileFormState, form: FormData) => Promise<ProfileFormState>;
  label: string;
  success: string;
  children?: ReactNode;
}) {
  const [state, dispatch, pending] = useActionState(action, {});
  return (
    <form action={dispatch} className="grid min-w-0 gap-2">
      <fieldset disabled={pending} className="grid min-w-0 gap-2">
        {children}
        <button className="button outline justify-self-start">{pending ? "Saving…" : label}</button>
      </fieldset>
      {state.error && <p className="auth-error" role="alert">{state.error}</p>}
      {state.saved && <p className="text-sm" role="status">{success}</p>}
    </form>
  );
}
