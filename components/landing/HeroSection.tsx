import Link from "next/link";
import Image from "next/image";
import { JobSearch } from "@/components/jobs/JobSearch";
import { Panel } from "@/components/shared/Workspace";

export function HeroSection() {
  return <section id="home" aria-labelledby="hero-title" className="hero">
    <Image src="/images/landing/hero.webp" alt="" fill priority sizes="100vw" className="hero-image" />
    <div className="wrap hero-content max-w-6xl space-y-5">
      <div className="hero-copy">
        <h1 id="hero-title">Find your next job in the Philippines</h1>
        <p className="hero-description">Explore open roles, build your professional profile, and apply with your resume.</p>
      </div>
      <Panel className="max-w-4xl text-slate-900"><JobSearch /></Panel>
      <Link className="button inverse" href="/employer-registration">Hire talent</Link>
    </div>
  </section>;
}
