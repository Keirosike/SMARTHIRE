import Image from "next/image";
import Link from "next/link";
import { Check } from "lucide-react";

function Benefits({ items }: { items: string[] }) {
  return <ul className="benefits">{items.map((item) => <li key={item}><Check size={19} />{item}</li>)}</ul>;
}

export function EmployersSection() {
  return <section className="section audience" id="employers"><div className="wrap split">
    <div className="audience-image"><Image src="/images/landing/employer.jpg" alt="People meeting in a workplace" fill sizes="(max-width: 760px) 94vw, 46vw" /></div>
    <div className="audience-copy">
      <p className="eyebrow">For employers</p><h2>Review applications in one place.</h2>
      <p className="muted">Organize applications, compare qualifications, and make informed hiring decisions with AI-assisted tools.</p>
      <Benefits items={["Reduce repetitive resume screening tasks.", "Compare applicants using job-related qualifications.", "Review matched and missing skills.", "Access explainable candidate recommendations.", "Maintain control over shortlisting decisions."]} />
      <Link className="button primary" href="/employer-registration">Get Started as an Employer</Link>
    </div>
  </div></section>;
}

export function ApplicantsSection() {
  return <section className="section section-blue audience" id="applicants"><div className="wrap split">
    <div className="audience-copy">
      <p className="eyebrow">For job seekers</p><h2>Find jobs and track applications.</h2>
      <p className="muted">Discover available jobs, submit your resume, and follow your application progress in one place.</p>
      <Benefits items={["Explore available job opportunities.", "Submit PDF or DOCX resumes.", "Manage your job applications.", "Track your application status."]} />
      <Link className="button primary" href="/jobs">Explore Job Opportunities</Link>
    </div>
    <div className="audience-image"><Image src="/images/landing/applicant.jpg" alt="A professional using a laptop outdoors" fill sizes="(max-width: 760px) 94vw, 46vw" /></div>
  </div></section>;
}
