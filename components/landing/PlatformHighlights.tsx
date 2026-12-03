import { FileSearch, ScanLine, ListOrdered, UserCheck } from "lucide-react";

const highlights = [
  { Icon: FileSearch, label: "AI Resume Feedback" },
  { Icon: ScanLine, label: "Required Skill Matching" },
  { Icon: ListOrdered, label: "Candidate Ranking" },
  { Icon: UserCheck, label: "Human-Controlled Hiring" },
];

export function PlatformHighlights() {
  return <section className="highlights" aria-label="Platform highlights">
    <ul className="wrap">{highlights.map(({ Icon, label }) => <li key={label}><Icon size={21} />{label}</li>)}</ul>
  </section>;
}
