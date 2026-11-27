import Link from "next/link";
import { sampleJobs } from "@/data/sampleJobs";
import { JobCard } from "./JobCard";
import { SectionHeading } from "./SectionHeading";

export function FeaturedJobs() {
  return <section className="section wrap" id="jobs">
    <SectionHeading label="Explore opportunities" title="Featured jobs" description="Six fictional listings in Panabo City, Davao City, and Tagum City." />
    <div className="grid-three">{sampleJobs.map((job) => <JobCard key={job.title} job={job} />)}</div>
    <div className="center-action"><Link className="button outline" href="/jobs">Browse All Jobs</Link><p>Live job listings are coming soon.</p></div>
  </section>;
}