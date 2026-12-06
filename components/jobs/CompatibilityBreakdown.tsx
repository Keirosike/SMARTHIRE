import type { Compatibility } from "@/lib/jobs/compatibility";

const labels = { exact: "Exact", equivalent: "Equivalent", related: "Related evidence", missing: "Not evidenced" };
const kinds: Record<string, string> = { skill: "Required skill", required: "Required qualification", education: "Education",
  experience: "Experience", preferred: "Preferred qualification" };
const sources: Record<string, string> = { skill: "Skill or qualification", education: "Education",
  experience: "Work entry", duty: "Responsibilities or project evidence", certification: "Certification", project: "Project" };

export function CompatibilityBreakdown({ value, employer = false }: { value: Compatibility; employer?: boolean }) {
  const provisional = value.version.endsWith("-resume");
  const contributions = Object.entries(kinds).flatMap(([kind, label]) => {
    const entries = value.breakdown.filter((item) => item.kind === kind);
    return entries.length ? [{ label, earned: entries.reduce((sum, item) => sum + item.weight * item.credit, 0),
      possible: entries.reduce((sum, item) => sum + item.weight, 0) }] : [];
  });
  return <details className="min-w-0 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm">
    <summary className="flex min-h-11 cursor-pointer items-center font-bold text-blue-950">
      {value.breakdown.length ? value.score + "% compatibility" : "No scorable requirements"}
      {employer && value.recommended && <span className="ml-2 rounded bg-emerald-100 px-2 text-emerald-900">Recommended for review</span>}
    </summary>
    <p className="muted">{provisional ? "Provisional score from the submitted résumé." : "Compatibility estimate from your saved profile."} Exact and equivalent evidence earns full credit. Related evidence earns half credit.</p>
    {employer && contributions.length > 0 && <dl className="mt-2 grid gap-1 sm:grid-cols-2">
      {contributions.map(({ label, earned, possible }) => <div key={label} className="flex flex-wrap gap-x-2"><dt>{label}</dt><dd className="font-semibold">{earned}/{possible} points</dd></div>)}
    </dl>}
    {employer && value.recommended && <p className="mt-2 font-semibold text-emerald-900">Recommended for review · Every scored required item has evidence and compatibility is at least 75%.</p>}
    {employer && !value.recommended && <p className="mt-2 muted">Review the evidence below before deciding whether to shortlist.</p>}
    <ul className="mt-2 divide-y divide-blue-200">
      {value.breakdown.map((item) => <li key={item.kind + item.requirement} className="py-2">
        <strong>{item.requirement}</strong>
        <p>{kinds[item.kind] ?? item.kind} · {labels[item.category]} · {item.weight * item.credit}/{item.weight} points</p>
        {item.source && <p className="muted">{sources[item.source] ?? item.source}
          {item.evidenceLabel ? " · " + item.evidenceLabel : ""}{item.concept ? " · " + item.concept.replaceAll("-", " ") : ""}</p>}
        {item.evidenceExcerpt && <p className="muted break-words">“{item.evidenceExcerpt}”</p>}
      </li>)}
    </ul>
    <p className="muted mt-2 text-xs">Scoring version {value.version}</p>
  </details>;
}
