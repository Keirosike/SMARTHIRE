import { BriefcaseBusiness, FileUp, ScanText, ListChecks } from "lucide-react";
import { SectionHeading } from "./SectionHeading";

const steps = [
  { Icon: BriefcaseBusiness, title: "Post a Job", text: "Employers publish job openings and define their qualification requirements." },
  { Icon: FileUp, title: "Submit a Resume", text: "Applicants discover opportunities and upload their resumes." },
  { Icon: ScanText, title: "Review Resume Skills", text: "Try private AI feedback with a fictional PDF. Review suggested skills before saving them." },
  { Icon: ListChecks, title: "Review and Shortlist", text: "HR staff review candidate recommendations and make the final decisions." },
];

export function HowItWorks() {
  return <section className="section wrap" id="process">
    <SectionHeading label="Simple recruitment process" title="How hiring works" />
    <ol className="steps">{steps.map(({ Icon, title, text }, index) => <li key={title}>
      <div className="step-marker"><span className="icon"><Icon size={23} /></span><span>{String(index + 1).padStart(2, "0")}</span></div>
      <h3>{title}</h3><p>{text}</p>
    </li>)}</ol>
  </section>;
}
