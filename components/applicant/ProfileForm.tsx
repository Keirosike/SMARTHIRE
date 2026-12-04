"use client";

import { startTransition, useActionState, useRef, type FormEvent } from "react";
import { controlClass } from "@/components/shared/Workspace";
import { ActionFeedback } from "@/components/shared/ActionFeedback";
import type { EntryValues, ProfileFormState } from "@/lib/applicant/profile";

export type ProfileField = {
  name: string;
  label: string;
  type?: "date" | "tel" | "email" | "url" | "textarea";
  required?: boolean;
  maxLength?: number;
  options?: readonly string[];
};

type ProfileAction = (state: ProfileFormState, form: FormData) => Promise<ProfileFormState>;
const control = controlClass;

export function ProfileForm({ action, fields, values, label, clearOnSave, lockOnSave }: {
  action: ProfileAction;
  fields: readonly ProfileField[];
  values?: EntryValues;
  label: string;
  clearOnSave?: boolean;
  lockOnSave?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, dispatch, pending] = useActionState(async (previous: ProfileFormState, data: FormData) => {
    const result = await action(previous, data);
    if (clearOnSave && result.saved) formRef.current?.reset();
    return result;
  }, {});

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    startTransition(() => dispatch(data));
  }

  return (
    <form ref={formRef} method="post" onSubmit={submit} className="grid min-w-0 gap-4" aria-busy={pending}>
      <fieldset disabled={pending || (lockOnSave && state.saved)} className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
        {fields.map(({ name, label: fieldLabel, type, required, maxLength, options }) => (
          <label key={name} className={`grid min-w-0 gap-1 text-sm font-semibold ${type === "textarea" ? "sm:col-span-2" : ""}`}>
            <span>{fieldLabel}{!required && <span className="muted font-normal"> (optional)</span>}</span>
            {options ? (
              <select name={name} required={required} defaultValue={values?.[name] ?? ""} className={control}>
                <option value="">Choose an option</option>
                {options.map((option) => <option key={option}>{option}</option>)}
              </select>
            ) : type === "textarea" ? (
              <textarea name={name} required={required} defaultValue={values?.[name] ?? ""} maxLength={maxLength} rows={3} className={control} />
            ) : (
              <input name={name} type={type ?? "text"} defaultValue={values?.[name] ?? ""} required={required}
                maxLength={maxLength} className={control} />
            )}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <button className="button primary" disabled={pending || (lockOnSave && state.saved)}>{pending ? "Saving…" : label}</button>
        {state.error && <ActionFeedback error>{state.error}</ActionFeedback>}
        {state.saved && !pending && <ActionFeedback>Saved.</ActionFeedback>}
      </div>
    </form>
  );
}

export function RemoveEntryForm({ action }: { action: ProfileAction }) {
  const [state, dispatch, pending] = useActionState(action, {});
  return (
    <form action={dispatch} className="mt-3 flex flex-wrap items-center gap-3"
      onSubmit={(event) => { if (!window.confirm("Remove this entry from your profile?")) event.preventDefault(); }}>
      <button className="button outline" disabled={pending}>{pending ? "Removing…" : "Remove entry"}</button>
      {state.error && <ActionFeedback error>{state.error}</ActionFeedback>}
    </form>
  );
}
