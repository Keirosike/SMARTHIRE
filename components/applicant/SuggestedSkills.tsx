"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { saveResumeSkills, saveSuggestedSkills } from "@/app/applicant/actions";
import { suggestedSkills } from "@/lib/applicant/suggested-skills";

export function SuggestedSkills({ savedNames, extracted }: { savedNames: string[]; extracted?: string[] }) {
  const [state, dispatch, pending] = useActionState(extracted ? saveResumeSkills : saveSuggestedSkills, {});
  const saved = new Set(savedNames.map((name) => name.toLowerCase()));
  const available = [...new Set(extracted ?? suggestedSkills)].filter((name) => !saved.has(name.toLowerCase()));
  if (available.length === 0) return null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => dispatch(data));
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/40 p-4" aria-busy={pending}>
      <fieldset disabled={pending} className="space-y-2">
        <legend className="text-sm font-bold">{extracted ? "Review extracted skills" : "Common skills"}</legend>
        <p className="text-sm">{extracted ? "Select the skills you can confirm. Saved profile skills count in future applications." :
          "Select the skills that apply to you, then add them together."}</p>
        <div className="flex flex-wrap gap-2">
          {available.map((name) => (
            <label key={name} className="cursor-pointer">
              <input type="checkbox" name="skills" value={name} className="peer sr-only" />
              <span className="inline-flex min-h-11 items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-sm
                peer-checked:border-blue-600 peer-checked:bg-blue-100 peer-checked:text-blue-900
                peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600
                peer-disabled:opacity-60">{name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <button className="button primary" disabled={pending}>{pending ? "Saving…" : "Add selected skills"}</button>
      {state.error && <p role="alert" className="auth-error text-sm">{state.error}</p>}
      {state.saved && !pending && <p role="status" className="text-sm">Skills saved.</p>}
    </form>
  );
}
