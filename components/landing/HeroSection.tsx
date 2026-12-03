import Link from "next/link";
import { JobSearch } from "@/components/jobs/JobSearch";
import { Panel } from "@/components/shared/Workspace";

export function HeroSection() {
  return <section id="home" aria-labelledby="hero-title" className="border-b border-blue-100 bg-blue-50 py-8 sm:py-12">
    <div className="wrap max-w-6xl space-y-5">
      <div className="max-w-3xl">
        <h1 id="hero-title" className="text-3xl font-bold tracking-tight sm:text-5xl">Find your next job in the Philippines</h1>
        <p className="muted mt-3 max-w-xl">Explore open roles, build your professional profile, and apply with your resume.</p>
      </div>
      <Panel><JobSearch /></Panel>
      <Link className="button outline" href="/employer-registration">Hire talent</Link>
    </div>
  </section>;
}
