import { FileCheck2, ShieldCheck, UserCheck } from "lucide-react";
import { SectionHeading } from "./SectionHeading";

const principles = [
  { Icon: FileCheck2, title: "Transparent Qualification Matching", text: "Review how each qualification relates to the requirements of the role." },
  { Icon: ShieldCheck, title: "Applicant Data Privacy", text: "Limit access to applicant information to authorized recruitment staff." },
  { Icon: UserCheck, title: "Human Review and Approval", text: "Recruiters review recommendations and make final hiring decisions." },
];

export function ResponsibleAI() {
  return <section className="section wrap" id="about">
    <SectionHeading label="Human-centered recruitment" title="Hiring decisions stay with recruiters." description="SmartHire Agent is designed to help HR teams review qualifications and make informed decisions." />
    <div className="grid-three principle-grid">{principles.map(({ Icon, title, text }) => <article className="card" key={title}>
      <span className="icon"><Icon size={23} /></span><h3>{title}</h3><p>{text}</p>
    </article>)}</div>
  </section>;
}