"use client";

import { useActionState } from "react";
import { reviewCompanyVerification } from "@/app/admin/actions";
import type { ProfileFormState } from "@/lib/applicant/profile";

export function ReviewVerificationForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(reviewCompanyVerification.bind(null, id), {} as ProfileFormState);
  return (
    <form action={action} className="grid min-w-0 gap-2" aria-busy={pending}>
      <label className="grid gap-1 text-sm font-semibold">Rejection reason (required when rejecting)
        <textarea name="reason" maxLength={1000} rows={2} disabled={pending}
          className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2" />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="button primary" name="decision" value="verified" disabled={pending}>Approve verification</button>
        <button className="button outline" name="decision" value="rejected" disabled={pending}>Reject verification</button>
      </div>
      {state.error && <p role="alert" className="auth-error">{state.error}</p>}
    </form>
  );
}
