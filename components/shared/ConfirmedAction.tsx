"use client";

import { useActionState, useState, startTransition } from "react";
import dynamic from "next/dynamic";
import { ActionFeedback } from "./ActionFeedback";
import type { ProfileFormState } from "@/lib/applicant/profile";

const ConfirmationDialog = dynamic(() => import("./ConfirmationDialog").then((module) => module.ConfirmationDialog));

export function ConfirmedAction({ action, label, description, success }: {
  action: (state: ProfileFormState, form: FormData) => Promise<ProfileFormState>;
  label: string; description: string; success: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, dispatch, pending] = useActionState(action, {});
  return <div className="grid justify-items-start gap-2">
    <button className="button outline" type="button" disabled={pending} onClick={() => setOpen(true)}>{pending ? "Saving…" : label}</button>
    {open && <ConfirmationDialog title={label + "?"} description={description} confirmLabel={label}
      onClose={() => setOpen(false)} onConfirm={() => {
        const form = new FormData();
        form.set("confirm", "on");
        setOpen(false);
        startTransition(() => dispatch(form));
      }} />}
    {state.error && <ActionFeedback error>{state.error}</ActionFeedback>}
    {state.saved && <ActionFeedback>{success}</ActionFeedback>}
  </div>;
}
