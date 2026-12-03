import { FileSearch, ScanLine, ListOrdered, Activity, PanelsTopLeft } from "lucide-react";
import { SectionHeading } from "./SectionHeading";

const features = [
  { Icon: FileSearch, title: "AI Resume Feedback", text: "Review suggested skills and feedback from a PDF resume when AI analysis is available." },
  { Icon: ScanLine, title: "Required Skill Matching", text: "Compare required skills with the skills candidates added to their profiles." },
  { Icon: ListOrdered, title: "Candidate Ranking", text: "See which required skills matched for each application." },
  { Icon: Activity, title: "Applicant Tracking", text: "Follow the progress of submitted job applications." },
  { Icon: PanelsTopLeft, title: "Recruitment Dashboard", text: "Manage job postings, applications, and recruitment activities in one place." },
];

export function FeaturesSection() {
  return <section className="section section-tint" id="features"><div className="wrap">
    <SectionHeading label="Platform features" title="Tools for reviewing applications" />
    <div className="grid-three feature-grid">{features.map(({ Icon, title, text }) => <article className="card" key={title}>
      <span className="icon"><Icon size={23} /></span><h3>{title}</h3><p>{text}</p>
    </article>)}</div>
  </div></section>;
}