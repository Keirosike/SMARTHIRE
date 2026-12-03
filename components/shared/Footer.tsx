import Link from "next/link";
import { Logo } from "./Logo";

const columns = [
  { title: "Applicants", links: [["Browse Jobs", "/jobs"], ["Create Account", "/signup"], ["My Applications", "/applicant/applications"]] },
  { title: "Employers", links: [["Employer Portal", "/employer"], ["Recruitment Features", "/#features"], ["How It Works", "/#process"]] },
  { title: "Resources", links: [["Privacy and AI", "/#about"], ["Frequently Asked Questions", "/#faq"]] },
];

export function Footer() {
  return <footer className="footer"><div className="wrap">
    <div className="footer-grid">
      <div><Logo /><p>AI-assisted recruitment for applicants and hiring teams.</p></div>
      {columns.map(({ title, links }) => <div key={title}><h2>{title}</h2><ul>
        {links.map(([label, href]) => <li key={label}><Link href={href}>{label}</Link></li>)}
      </ul></div>)}
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} SmartHire Agent</span></div>
  </div></footer>;
}
