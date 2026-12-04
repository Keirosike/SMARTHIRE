import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { reviewApplication } from "@/app/jobs/actions";
import { ConfirmedAction } from "@/components/shared/ConfirmedAction";
import { CompatibilityBreakdown } from "@/components/jobs/CompatibilityBreakdown";
import type { Compatibility } from "@/lib/jobs/compatibility";
import { ApplicationStatus, controlClass, PageHeading, Panel, Pagination, ResultState } from "@/components/shared/Workspace";
import { WorkspaceFilters } from "@/components/shared/WorkspaceFilters";
import { applicationStatuses, employerWorkspace } from "@/lib/employer/recruitment";
import { listingDate, pageParam, patternParam, textParam, type SearchParams } from "@/lib/jobs/search";

type Qualifications = {
  headline: string | null; skills: string[];
  education: { credential: string; field_of_study: string | null; institution: string }[];
  experience: { job_title: string; employer: string; start_date: string; end_date: string | null }[];
};
type Application = {
  job_id: string; applicant_id: string; applicant_name: string; job_title: string; contact_email: string; share_profile_resume: boolean;
  matched_skills: string[]; required_skill_count: number; status: string; submitted_at: string;
  shared_qualifications: Qualifications | null; compatibility: Compatibility | null; jobs: { required_skills: string[] };
};

export async function CandidateWorkspace({ jobId, shortlist = false, params }: {
  jobId?: string; shortlist?: boolean; params: SearchParams;
}) {
  const { client, company, owner, ready, error } = await employerWorkspace();
  const title = shortlist ? "Shortlisted candidates" : "Candidates";
  if (error) return <><PageHeading title={title} /><ResultState error>Company access could not be verified.</ResultState></>;
  if (!company || !owner || !ready) {
    if (jobId) notFound();
    return <><PageHeading title={title} /><ResultState>
      Only the company owner with a complete company profile can review applications. <Link className="text-blue-800 underline" href="/employer/company">Company profile</Link>
    </ResultState></>;
  }
  if (jobId && !z.uuid().safeParse(jobId).success) notFound();
  const q = textParam(params.q);
  const status = shortlist ? "shortlisted" : applicationStatuses.find(([value]) => value === params.status)?.[0] ?? "";
  const page = pageParam(params.page);
  let jobQuery = client.from("jobs").select("id,title,location").eq("company_id", company.id).not("published_at", "is", null);
  if (jobId) jobQuery = jobQuery.eq("id", jobId);
  const options = await jobQuery.order("title").order("id").returns<{ id: string; title: string; location: string }[]>();
  if (options.error) return <><PageHeading title={title} /><ResultState error>Company jobs could not be loaded.</ResultState></>;
  const selected = options.data?.find(({ id }) => id === (jobId ?? params.job));
  if (jobId && !selected) notFound();
  const href = jobId ? "/employer/jobs/" + jobId + "/candidates" : shortlist ? "/employer/shortlisted" : "/employer/candidates";
  let query = client.from("job_applications").select(
    "job_id,applicant_id,applicant_name,job_title,contact_email,share_profile_resume,matched_skills,required_skill_count,status,submitted_at,shared_qualifications,compatibility,jobs!inner(company_id,required_skills)",
    { count: "exact" },
  ).eq("jobs.company_id", company.id);
  if (selected) query = query.eq("job_id", selected.id);
  if (status) query = query.eq("status", status);
  if (q) query = query.or(["applicant_name", "job_title"].map((field) => field + ".ilike." + patternParam(q)).join(","));
  if (selected) query = query.order("compatibility_score", { ascending: false, nullsFirst: false });
  const offset = (page - 1) * 15;
  const { data, error: applicationsError, count } = await query.order("submitted_at", { ascending: !!selected })
    .order("job_id").order("applicant_id").range(offset, offset + 15).returns<Application[]>();
  const heading = jobId && selected ? "Candidates for " + selected.title : title;
  return <>
    <PageHeading title={heading} description={selected ? selected.location + " · Ranked by shared compatibility at submission. Applications without a shared score follow."
      : "Review applications across your company’s listings."}
      actions={<Link className="button outline" href="/employer/jobs">Manage jobs</Link>} />
    <WorkspaceFilters href={href} q={q} status={status} options={shortlist ? [] : applicationStatuses} label="Filter candidates"
      extra={!jobId && <label className="grid min-w-0 flex-[0_1_14rem] gap-1 text-sm font-semibold">Job
        <select name="job" defaultValue={selected?.id ?? ""} className={controlClass}>
          <option value="">All jobs</option>{options.data?.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}
        </select>
      </label>} />
    {applicationsError ? <ResultState error>Applications could not be loaded.</ResultState> : <>
      {count !== null && <p className="muted text-sm">{count} {count === 1 ? "candidate" : "candidates"}</p>}
      {!data?.length ? <ResultState>No candidates match your filters.</ResultState> :
        <ul className="grid gap-3">{data.slice(0, 15).map((row) => <li key={row.job_id + row.applicant_id}><Candidate row={row} /></li>)}</ul>}
      <Pagination page={page} hasNext={(data?.length ?? 0) > 15}
        href={(next) => href + "?" + new URLSearchParams({ q, status: shortlist ? "" : status, job: selected?.id ?? "", page: String(next) })} />
    </>}
  </>;
}

function Candidate({ row }: { row: Application }) {
  const qualifications = row.shared_qualifications;
  const unmatched = (row.jobs?.required_skills ?? []).filter((skill) => !row.matched_skills.includes(skill));
  return <Panel className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold">{row.applicant_name}</h2>
        {qualifications?.headline && <p>{qualifications.headline}</p>}
        <p className="muted text-sm">{row.job_title} · Applied {listingDate(row.submitted_at)}</p>
      </div>
      <ApplicationStatus status={row.status} />
    </div>
    {row.compatibility ? <CompatibilityBreakdown value={row.compatibility} employer /> : <div className="space-y-1 rounded-md bg-slate-50 p-3 text-sm">
      <p className="font-semibold">Skill match: {row.matched_skills.length} of {row.required_skill_count}</p>
      {row.matched_skills.length > 0 && <p>Matched: {row.matched_skills.join(", ")}</p>}
      {unmatched.length > 0 && <p>Not matched: {unmatched.join(", ")}</p>}
      <p className="muted">This application has no shared compatibility score.</p>
    </div>}
    <details className="space-y-3">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-blue-800">Candidate details</summary>
      <a className="text-sm text-blue-800 underline" href={"mailto:" + row.contact_email}>{row.contact_email}</a>
      {qualifications ? <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="font-bold">Confirmed profile skills</dt><dd>{qualifications.skills.join(", ") || "No skills listed"}</dd></div>
        <div><dt className="font-bold">Education</dt><dd>{qualifications.education.length ? <ul>{qualifications.education.map((item, index) =>
          <li key={index}>{[item.credential, item.field_of_study, item.institution].filter(Boolean).join(" · ")}</li>)}</ul> : "No education listed"}</dd></div>
        <div><dt className="font-bold">Work experience</dt><dd>{qualifications.experience.length ? <ul>{qualifications.experience.map((item, index) =>
          <li key={index}>{item.job_title} · {item.employer} · {item.start_date.slice(0, 4)}–{item.end_date?.slice(0, 4) ?? "present"}</li>)}</ul> : "No work experience listed"}</dd></div>
      </dl> : <p className="muted text-sm">This application did not include additional profile qualifications.</p>}
    </details>
    {row.share_profile_resume && <a className="button outline" href={"/employer/jobs/" + row.job_id + "/resumes/" + row.applicant_id}
      target="_blank" rel="noopener noreferrer">View shared profile resume</a>}
    <div className="flex flex-wrap items-start gap-2">
      {applicationStatuses.filter(([value]) => value !== row.status).map(([value]) => (
        <ConfirmedAction key={value} action={reviewApplication.bind(null, row.job_id, row.applicant_id, value)}
          label={value === "shortlisted" ? "Shortlist" : value === "declined" ? "Decline" : "Return to submitted"}
          description={"Change " + row.applicant_name + "’s application status?"} success="Application status updated." />
      ))}
    </div>
  </Panel>;
}
