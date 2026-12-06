import { FileCheck2, ShieldCheck, UserCheck } from "lucide-react";
import { SectionHeading } from "./SectionHeading";

const principles = [
  { Icon: FileCheck2, title: "Transparent Qualification Matching", text: "Review which saved applicant skills match job requirements." },
  { Icon: ShieldCheck, title: "Applicant Data Privacy", text: "Recruitment access is limited to authorized staff. When screening is enabled, SmartHire uses Google Gemini to process submitted résumé PDFs." },
  { Icon: UserCheck, title: "Human Review and Approval", text: "Recruiters review applications and decide whom to shortlist." },
];

export function ResponsibleAI() {
  return <section className="section wrap" id="about">
    <SectionHeading label="Human-centered recruitment" title="Hiring decisions stay with recruiters." description="SmartHire Agent is designed to help HR teams review qualifications and make informed decisions." />
    <div className="grid-three principle-grid">{principles.map(({ Icon, title, text }) => <article className="card" key={title}>
      <span className="icon"><Icon size={23} /></span><h3>{title}</h3><p>{text}</p>
    </article>)}</div>
  </section>;
}
