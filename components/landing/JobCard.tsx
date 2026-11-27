import { MapPin, BriefcaseBusiness } from "lucide-react";
import type { sampleJobs } from "@/data/sampleJobs";

const dateFormat = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "UTC" });

export function JobCard({ job }: { job: (typeof sampleJobs)[number] }) {
  return <article className="card job-card">
    <div className="job-top"><span className="icon initials" aria-hidden="true">{job.initials}</span><div><h3>{job.title}</h3><p>{job.company}</p></div></div>
    <div className="job-meta"><span><MapPin size={15} />{job.location}</span><span><BriefcaseBusiness size={15} />{job.type}</span></div>
    <ul className="skills" aria-label="Required skills">{job.skills.map((skill) => <li key={skill}>{skill}</li>)}</ul>
    <details className="job-details">
      <summary>View Details<span className="sr-only"> for {job.title}</span></summary>
      <p>{job.description}</p>
    </details>
    <time dateTime={job.posted}>Demo posting · {dateFormat.format(new Date(job.posted))}</time>
  </article>;
}