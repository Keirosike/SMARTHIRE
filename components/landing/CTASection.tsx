import Link from "next/link";

export function CTASection() {
  return <section className="section cta"><div className="wrap">
    <h2>Better Hiring Starts with SmartHire Agent.</h2>
    <p>Discover new opportunities or simplify your recruitment process through one intelligent platform.</p>
    <div className="actions"><Link className="button inverse" href="/jobs">Find a job</Link><Link className="button on-dark" href="/employer-registration">Hire talent</Link></div>
  </div></section>;
}
