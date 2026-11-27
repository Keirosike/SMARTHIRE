import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { SectionHeading } from "./SectionHeading";

const questions = [
  ["What is SmartHire Agent?", "SmartHire Agent is an AI-assisted recruitment platform designed for job seekers and hiring teams. This site previews the planned experience."],
  ["How does AI-assisted resume screening work?", "The planned screening workflow extracts qualifications from a resume and compares them with the requirements specified for a job."],
  ["What resume formats are supported?", "The planned upload workflow supports PDF and DOCX resumes."],
  ["Does AI make the final hiring decision?", "Recruiters review the recommendations and make the final hiring decisions."],
  ["How can applicants track their applications?", "Once accounts and applications are available, applicants will be able to view their status from the applicant dashboard."],
  ["How is applicant information protected?", "The planned system limits resume access to authorized users. Resume uploads are unavailable on this demonstration site."],
];

export function FAQSection() {
  return <section className="section section-tint" id="faq"><div className="wrap faq">
    <SectionHeading label="Frequently asked questions" title="Common Questions About SmartHire Agent" />
    <Accordion type="single" collapsible>
      {questions.map(([question, answer]) => <AccordionItem className="faq-item" key={question} value={question}>
        <AccordionTrigger className="faq-trigger">{question}</AccordionTrigger>
        <AccordionContent className="faq-answer"><p>{answer}</p></AccordionContent>
      </AccordionItem>)}
    </Accordion>
  </div></section>;
}