import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { SectionHeading } from "./SectionHeading";

const questions = [
  ["What is SmartHire Agent?", "SmartHire Agent is an AI-assisted recruitment platform designed for job seekers and hiring teams. Applicants can find jobs and track applications. Employers can publish openings and review candidates."],
  ["How does AI-assisted resume screening work?", "With your consent, AI resume analysis can suggest skills and give feedback on a fictional PDF. You decide which skills to add to your profile."],
  ["What resume formats are supported?", "SmartHire supports PDF resumes. The upload screen shows the size limit for your environment."],
  ["Does AI make the final hiring decision?", "Recruiters review the recommendations and make the final hiring decisions."],
  ["How can applicants track their applications?", "Open My Applications in the Applicant workspace to view the status of each submission."],
  ["How is applicant information protected?", "Your PDF is stored privately. Employers can access it when you share it with them through a job application."],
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