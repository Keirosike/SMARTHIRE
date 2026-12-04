import Link from "next/link";
import { MapPin } from "lucide-react";
import { listingDate, type Listing } from "@/lib/jobs/search";
import { CompanyMark } from "./CompanyMark";

export function ListingCard({ job, compact = false, selectionHref, selected, percentage, workspace = false }: {
  job: Listing; compact?: boolean; selectionHref?: string; selected?: boolean; percentage?: number; workspace?: boolean;
}) {
  return <article className={"min-w-0 space-y-2 " + (workspace ? "role-card" : "rounded-lg border p-4 " +
    (selected ? "border-hire-line bg-white lg:border-hire lg:bg-hire-pale" : "border-hire-line bg-white"))}>
    <div className={workspace ? "grid gap-3" : "flex items-start gap-3"}>
      <CompanyMark jobId={job.id} showLogo={job.show_company_logo} />
      <div className="min-w-0">
        <h3 className="text-base font-semibold">
          <Link className={"text-hire-dark underline-offset-4 hover:underline " + (selectionHref ? "lg:hidden" : "")}
            href={"/jobs/" + job.id}>{job.title}</Link>
          {selectionHref && <Link className="hidden text-hire-dark underline-offset-4 hover:underline lg:inline"
            aria-current={selected ? "true" : undefined} href={selectionHref} scroll={false}>{job.title}</Link>}
        </h3>
        <p className="muted mt-1 text-sm">{job.company_name}</p>
      </div>
    </div>
    <div className="muted flex flex-wrap gap-x-3 gap-y-1 text-sm">
      <span className="inline-flex items-center gap-1.5"><MapPin size={15} className="shrink-0" aria-hidden="true" />{job.location}</span>
      {job.employment_type && <span>{job.employment_type}</span>}
      {job.work_arrangement && <span>{job.work_arrangement}</span>}
    </div>
    {job.salary_label && <p className="text-sm font-semibold text-slate-800">{job.salary_label}</p>}
    {percentage !== undefined && <p className="text-xs font-semibold text-hire-dark">{percentage}% compatibility</p>}
    {!compact && job.description && <p className="muted text-sm">{job.description.length > 220 ? job.description.slice(0, 220).trimEnd() + "…" : job.description}</p>}
    {!compact && job.required_skills?.length > 0 && <ul className="flex flex-wrap gap-1.5" aria-label="Required skills">
      {job.required_skills.map((skill) => <li className="rounded border border-blue-100 bg-blue-50 px-2 py-0.5 text-xs text-blue-900" key={skill}>{skill}</li>)}
    </ul>}
    {job.published_at && <time className="muted block text-xs" dateTime={job.published_at}>Posted {listingDate(job.published_at)}</time>}
    {workspace && <Link href={"/jobs/" + job.id} className="button primary" aria-label={"View job: " + job.title}>View job</Link>}
  </article>;
}
