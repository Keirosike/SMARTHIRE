import Link from "next/link";
import { Logo } from "./Logo";

const columns = [
  { title: "Applicants", links: [["Browse Jobs", "/jobs"], ["Create Account", "/signup"], ["My Applications", "/applicant/applications"]] },
  { title: "Employers", links: [["Employer Portal", "/employer"], ["Recruitment Features", "#features"], ["How It Works", "#process"]] },
  { title: "Resources", links: [["About Us", "#about"], ["Privacy Policy", "#privacy"], ["Terms and Conditions", "#terms"], ["Contact Us", "#contact"]] },
];

export function Footer() {
  return <footer className="footer"><div className="wrap">
    <div className="footer-grid">
      <div><Logo /><p>AI-assisted recruitment for applicants and hiring teams.</p></div>
      {columns.map(({ title, links }) => <div key={title}><h2>{title}</h2><ul>
        {links.map(([label, href]) => <li key={label}><Link href={href}>{label}</Link></li>)}
      </ul></div>)}
    </div>
    <div className="resource-status">
      <p id="privacy">Privacy Policy · Coming soon</p>
      <p id="terms">Terms and Conditions · Coming soon</p>
      <p id="contact">Contact Us · Coming soon</p>
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} SmartHire Agent</span><div><a href="#privacy">Privacy Policy</a><a href="#terms">Terms and Conditions</a></div></div>
  </div></footer>;
}
