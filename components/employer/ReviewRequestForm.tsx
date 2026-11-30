"use client";

import { useActionState } from "react";
import { reviewEmployerRequest } from "@/app/admin/actions";

export function ReviewRequestForm({ requestId }: { requestId: string }) {
  const [state, action, pending] = useActionState(reviewEmployerRequest.bind(null, requestId), {});
  return (
    <form action={action} className="grid min-w-0 grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center" aria-busy={pending}>
      <button name="decision" value="approved" className="button primary" disabled={pending}>Approve</button>
      <button name="decision" value="declined" className="button outline" disabled={pending}>Decline</button>
      {state.error && <span role="alert" className="auth-error col-span-2 text-sm">{state.error}</span>}
    </form>
  );
}
