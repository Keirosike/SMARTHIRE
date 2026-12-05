"use client";

import { useActionState } from "react";
import { setNoWorkExperience } from "@/app/applicant/actions";
import type { ProfileFormState } from "@/lib/applicant/profile";

export function ExperienceChoice({ selected, onboarding = false }: { selected: boolean; onboarding?: boolean }) {
  const [state, action, pending] = useActionState<ProfileFormState>(setNoWorkExperience.bind(null, !selected), {});
  return (
    <form action={action} className="space-y-2" aria-busy={pending}>
      <p className="text-sm">
        {selected ? "You’ve marked this step as complete without adding a job." : "Applying for your first job? You can continue without adding work experience."}
      </p>
      <button className={`button ${selected ? "outline" : "primary"}`} disabled={pending}>
        {pending ? "Saving…" : selected ? onboarding ? "Yes, I have work experience" : "Undo no-experience choice" : onboarding ? "No, I have no work experience yet" : "I don’t have work experience yet"}
      </button>
      {state.error && <p role="alert" className="auth-error text-sm">{state.error}</p>}
    </form>
  );
}
