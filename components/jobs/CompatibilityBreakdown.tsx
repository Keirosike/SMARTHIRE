import type { Compatibility } from "@/lib/jobs/compatibility";

const labels = { exact: "Exact", equivalent: "Equivalent", related: "Related evidence", missing: "Not evidenced" };
const kinds: Record<string, string> = { skill: "Required skill", required: "Required qualification", education: "Education",
  experience: "Experience", preferred: "Preferred qualification" };
const sources: Record<string, string> = { skill: "confirmed profile skill", education: "confirmed education",
  experience: "confirmed work entry", duty: "confirmed responsibilities" };

export function CompatibilityBreakdown({ value, employer = false }: { value: Compatibility; employer?: boolean }) {
  return <details className="min-w-0 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm">
    <summary className="flex min-h-11 cursor-pointer items-center font-bold text-blue-950">
      {value.breakdown.length ? value.score + "% compatibility" : "No scorable requirements"}
      {employer && value.recommended && <span className="ml-2 rounded bg-emerald-100 px-2 text-emerald-900">Recommended for review</span>}
    </summary>
    <p className="muted">Weighted evidence from confirmed qualifications. Exact and equivalent evidence earns full credit. Related evidence earns half credit.</p>
    {employer && value.recommended && <p className="mt-2 font-semibold text-emerald-900">Recommended for review · Every scored required item has evidence and compatibility is at least 75%.</p>}
    {employer && !value.recommended && <p className="mt-2 muted">Review the evidence below before deciding whether to shortlist.</p>}
    <ul className="mt-2 divide-y divide-blue-200">
      {value.breakdown.map((item) => <li key={item.kind + item.requirement} className="py-2">
        <strong>{item.requirement}</strong>
        <p>{kinds[item.kind] ?? item.kind} · {labels[item.category]} · {item.weight * item.credit}/{item.weight} points</p>
        {item.source && <p className="muted">{sources[item.source] ?? item.source}
          {item.evidenceLabel ? " · " + item.evidenceLabel : ""}{item.concept ? " · " + item.concept.replaceAll("-", " ") : ""}</p>}
      </li>)}
    </ul>
    <p className="muted mt-2 text-xs">Scoring version {value.version}</p>
  </details>;
}
