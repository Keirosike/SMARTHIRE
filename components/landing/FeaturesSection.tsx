import { FileSearch, ScanLine, ListOrdered, ListChecks, Activity, PanelsTopLeft } from "lucide-react";
import { SectionHeading } from "./SectionHeading";

const features = [
  { Icon: FileSearch, title: "AI-Assisted Resume Screening", text: "Extract skills, education, and work experience from uploaded resumes." },
  { Icon: ScanLine, title: "Semantic Skill Matching", text: "Identify related qualifications beyond exact-keyword searches." },
  { Icon: ListOrdered, title: "Candidate Ranking", text: "Compare applicants using transparent, job-related qualification scores." },
  { Icon: ListChecks, title: "Shortlist Recommendations", text: "Identify candidates whose qualifications warrant further review." },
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