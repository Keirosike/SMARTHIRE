import { removeEntry, saveEntry } from "@/app/applicant/actions";
import type { EntryKind, ProfileEntry } from "@/lib/applicant/profile";
import { ProfileForm, RemoveEntryForm, type ProfileField } from "./ProfileForm";
import { ExperienceChoice } from "./ExperienceChoice";
import { SuggestedSkills } from "./SuggestedSkills";

const sections = {
  education: {
    title: "Education", singular: "education", titleKey: "institution", subtitleKey: "credential",
    fields: [
      { name: "institution", label: "School or university", required: true, maxLength: 160 },
      { name: "credential", label: "Degree or program", required: true, maxLength: 160 },
      { name: "field_of_study", label: "Field of study", maxLength: 160 },
      { name: "start_date", label: "Start date", type: "date", required: true },
      { name: "end_date", label: "End date", type: "date" },
    ],
  },
  experience: {
    title: "Work experience", singular: "experience", titleKey: "job_title", subtitleKey: "employer",
    fields: [
      { name: "job_title", label: "Job title", required: true, maxLength: 160 },
      { name: "employer", label: "Employer", required: true, maxLength: 160 },
      { name: "start_date", label: "Start date", type: "date", required: true },
      { name: "end_date", label: "End date", type: "date" },
      { name: "description", label: "Description", type: "textarea", maxLength: 2000 },
    ],
  },
  skills: {
    title: "Skills", singular: "skill", titleKey: "name", subtitleKey: null,
    fields: [{ name: "name", label: "Skill", required: true, maxLength: 80 }],
  },
} satisfies Record<EntryKind, { title: string; singular: string; titleKey: string; subtitleKey: string | null; fields: ProfileField[] }>;

export function EntrySection({ kind, entries, noWorkExperience = false, compact = false, onboarding = false }: {
  kind: EntryKind;
  entries: ProfileEntry[];
  noWorkExperience?: boolean;
  compact?: boolean;
  onboarding?: boolean;
}) {
  const { title, singular, titleKey, subtitleKey, fields } = sections[kind];
  const addForm = <ProfileForm action={saveEntry.bind(null, kind, undefined)} fields={fields} label={`Add ${singular}`} clearOnSave />;
  return (
    <section className="card min-w-0 space-y-4" id={kind} aria-labelledby={`${kind}-title`}>
      <h2 id={`${kind}-title`} className="text-xl font-bold">{title}</h2>
      {kind === "experience" && entries.length === 0 && <ExperienceChoice selected={noWorkExperience} onboarding={onboarding} />}
      {entries.map((entry) => (
        <details key={entry.id} className="rounded-lg border border-slate-200 px-4 py-3">
          <summary className="cursor-pointer break-words text-sm font-semibold">
            {entry[titleKey]}{subtitleKey && entry[subtitleKey] && <span className="muted ml-2 font-normal">{entry[subtitleKey]}</span>}
          </summary>
          <div className="mt-4">
            <ProfileForm action={saveEntry.bind(null, kind, entry.id)} fields={fields} values={entry} label="Save changes" />
            <RemoveEntryForm action={removeEntry.bind(null, kind, entry.id)} />
          </div>
        </details>
      ))}
      {!compact && kind === "skills" && <SuggestedSkills savedNames={entries.flatMap(({ name }) => name ? [name] : [])} />}
      {onboarding && kind === "experience" && noWorkExperience && !entries.length ? null : (compact || kind === "experience") ? (
        <details className="rounded-lg border border-blue-200 bg-blue-50/40 px-4 py-3">
          <summary className="cursor-pointer text-sm font-bold text-blue-800">{onboarding && kind === "experience" && !entries.length ? "Yes, I have work experience" : `Add ${singular}`}</summary>
          <div className="mt-4 space-y-3">{compact && kind === "skills" && <SuggestedSkills savedNames={entries.flatMap(({ name }) => name ? [name] : [])} />}{addForm}</div>
        </details>
      ) : addForm}
    </section>
  );
}
