import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { confirmScreeningSkill, hideDeclinedCandidate, reviewApplication } from "@/app/jobs/actions";
import { JobAction } from "@/components/jobs/JobAction";
import { ConfirmedAction } from "@/components/shared/ConfirmedAction";
import { CompatibilityBreakdown } from "@/components/jobs/CompatibilityBreakdown";
import type { Compatibility } from "@/lib/jobs/compatibility";
import { ApplicationStatus, controlClass, PageHeading, Panel, Pagination, ResultState } from "@/components/shared/Workspace";
import { WorkspaceFilters } from "@/components/shared/WorkspaceFilters";
import { applicationStatuses, employerWorkspace } from "@/lib/employer/recruitment";
import { listingDate, pageParam, patternParam, textParam, type SearchParams } from "@/lib/jobs/search";
import { screeningInProgress, screeningLabel } from "@/lib/jobs/screening-status";
import { ScreeningRefresh } from "@/components/jobs/ScreeningRefresh";
import { hiringHistory, type HiringEvent } from "@/lib/jobs/hiring";
import { HiringActions } from "@/components/employer/HiringActions";

const candidateRanks = z.array(z.object({ applicant_id: z.uuid(), rank: z.number().int().positive() }));

type Qualifications = {
  headline: string | null; skills: string[];
  education: { credential: string; field_of_study: string | null; institution: string }[];
  certifications?: string[]; projects?: string[];
  reviewed_skills?: string[];
  experience: { job_title: string | null; employer: string | null; start_date: string | null; end_date: string | null }[];
};
type Application = {
  job_id: string; applicant_id: string; applicant_name: string; job_title: string; contact_email: string; share_profile_resume: boolean;
  matched_skills: string[]; required_skill_count: number; status: string; submitted_at: string;
  shared_qualifications: Qualifications | null; compatibility: Compatibility | null; jobs: { required_skills: string[] };
  screening_status: string | null; screening_retry_at: string | null; screening_started_at: string | null; screening_correction: string | null;
};

export async function CandidateWorkspace({ jobId, shortlist = false, params, review }: {
  jobId?: string; shortlist?: boolean; params: SearchParams; review?: { job: string; applicant: string };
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
  if (review && (!z.uuid().safeParse(review.job).success || !z.uuid().safeParse(review.applicant).success)) notFound();
  const q = textParam(params.q);
  const status = shortlist ? "shortlisted" : applicationStatuses.find(([value]) => value === params.status)?.[0] ?? "";
  const page = pageParam(params.page);
  let jobQuery = client.from("jobs").select("id,title,location").eq("company_id", company.id).not("published_at", "is", null);
  if (jobId) jobQuery = jobQuery.eq("id", jobId);
  const options = await jobQuery.order("title").order("id").returns<{ id: string; title: string; location: string }[]>();
  if (options.error) return <><PageHeading title={title} /><ResultState error>Company jobs could not be loaded.</ResultState></>;
  const selected = options.data?.find(({ id }) => id === (jobId ?? params.job));
  if (jobId && !selected) notFound();
  const href = jobId ? "/employer/jobs/" + jobId + "/candidates" : "/employer/shortlisted";
  const filterParams = (next: number) => new URLSearchParams({
    q, status: shortlist ? "" : status, job: jobId ? "" : selected?.id ?? "", page: String(next),
  });
  const pageHref = (next: number) => href + "?" + filterParams(next) + "#candidate-results";
  const reviewHref = (job: string, applicant: string) => {
    const search = filterParams(page);
    const path = shortlist ? `/employer/shortlisted/${job}/${applicant}` : `/employer/jobs/${job}/candidates/${applicant}`;
    return `${path}?${search}`;
  };
  if (!review && typeof params.candidate === "string") {
    const [job, applicant] = params.candidate.split("_");
    if (z.uuid().safeParse(job).success && z.uuid().safeParse(applicant).success && (!jobId || job === jobId)) {
      redirect(reviewHref(job, applicant));
    }
  }
  let query = client.from("job_applications").select(
    "job_id,applicant_id,applicant_name,job_title,contact_email,share_profile_resume,matched_skills,required_skill_count,status,submitted_at,shared_qualifications,compatibility,screening_status,screening_retry_at,screening_started_at,screening_correction,jobs!inner(company_id,required_skills)",
    { count: "exact" },
  ).eq("jobs.company_id", company.id).is("employer_hidden_at", null);
  if (review) {
    query = query.eq("job_id", review.job).eq("applicant_id", review.applicant).limit(1);
  } else {
    if (selected) query = query.eq("job_id", selected.id).order("compatibility_score", { ascending: false, nullsFirst: false });
    if (status) query = query.eq("status", status);
    if (q) query = query.or(["applicant_name", "job_title"].map((field) => field + ".ilike." + patternParam(q)).join(","));
  }
  const offset = (page - 1) * 15;
  const result = review ? query : query.order("submitted_at", { ascending: !!selected })
    .order("job_id").order("applicant_id").range(offset, offset + 15);
  const { data, error: applicationsError, count } = await result.returns<Application[]>();
  const rows = data?.slice(0, 15) ?? [];
  const scored = rows.filter((row) => row.compatibility?.breakdown.length);
  const rankedJob = review?.job ?? selected?.id;
  const ranks = rankedJob && scored.length ? await client.rpc("employer_candidate_ranks", {
    target: rankedJob, candidates: scored.map((row) => row.applicant_id),
  }) : null;
  const rankRows = candidateRanks.safeParse(ranks?.data).data;
  const rankByApplicant = new Map(rankRows?.map(({ applicant_id, rank }) => [applicant_id, rank]));
  const activeScreenings = rows.filter((row) => screeningInProgress(row.screening_status, row.screening_retry_at ?? row.screening_started_at ?? row.submitted_at));
  const retryAt = activeScreenings.map((row) => row.screening_retry_at ?? "").sort()[0] || undefined;
  if (review) {
    const candidate = rows[0];
    if (!candidate && !applicationsError) redirect(pageHref(page));
    const history = candidate ? await client.rpc("application_hiring_history", { target: candidate.job_id, candidate: candidate.applicant_id }) : null;
    const events = history && !history.error ? hiringHistory.safeParse(history.data).data : undefined;
    return <>
      {activeScreenings.length > 0 && <ScreeningRefresh retryAt={retryAt} />}
      <PageHeading title={shortlist ? "Shortlisted candidate review" : "Candidate review"}
        actions={<Link className="button outline" href={pageHref(page)}>{shortlist ? "Back to shortlisted candidates" : "Back to candidates"}</Link>} />
      {candidate ? <Candidate row={candidate} rank={rankByApplicant.get(candidate.applicant_id)} events={events} />
        : <ResultState error>The application could not be loaded.</ResultState>}
    </>;
  }
  const heading = jobId && selected ? "Candidates for " + selected.title : title;
  return <>
    {activeScreenings.length > 0 && <ScreeningRefresh retryAt={retryAt} />}
    <PageHeading title={heading} description={selected ? selected.location + " · Rank reflects all scored applications for this job. Applications without a score follow."
      : "Review applications across your company’s listings."}
      actions={<Link className="button outline" href="/employer/jobs">Manage jobs</Link>} />
    <WorkspaceFilters href={href} q={q} status={status} options={shortlist ? [] : applicationStatuses} label="Filter candidates"
      extra={!jobId && <label className="grid min-w-0 flex-[0_1_14rem] gap-1 text-sm font-semibold">Job
        <select name="job" defaultValue={selected?.id ?? ""} className={controlClass}>
          <option value="">All jobs</option>{options.data?.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}
        </select>
      </label>} />
    {applicationsError ? <ResultState error>Applications could not be loaded.</ResultState> : <>
      {ranks && !rankRows && <p className="muted text-sm" role="status">Rank numbers are unavailable. Stored scores are still shown.</p>}
      <p id="candidate-results" tabIndex={-1} className="muted scroll-mt-24 text-sm">
        {count === null ? "Results" : `${count} ${count === 1 ? "candidate" : "candidates"}`}
      </p>
      {!rows.length ? <ResultState>No candidates match your filters.</ResultState> :
          <ul className="grid min-w-0 gap-2 sm:grid-cols-2" aria-label="Candidates">
            {rows.map((row) => <li key={row.job_id + "_" + row.applicant_id}>
              <Link href={reviewHref(row.job_id, row.applicant_id)}
                className="flex h-full min-h-11 items-start gap-3 break-words rounded-lg border border-hire-line bg-white p-3 hover:border-hire">
                <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-hire-pale font-semibold text-hire-dark">
                  {row.applicant_name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
                </span>
                <span className="min-w-0 space-y-1">
                  <span className="block font-semibold text-hire-dark">{row.applicant_name}</span>
                  <span className="muted block text-xs">{row.shared_qualifications?.headline || row.job_title} · {listingDate(row.submitted_at)}</span>
                  <ApplicationStatus status={row.status} />
                  {row.compatibility?.breakdown.length ? <span className="block text-xs font-semibold text-hire-dark">
                    {rankByApplicant.has(row.applicant_id) && `Rank ${rankByApplicant.get(row.applicant_id)} · `}
                    {row.compatibility.score}% match{row.compatibility.version.endsWith("-resume") && " · Provisional"}
                    {row.compatibility.recommended && <span className="block text-emerald-800">Shortlist recommendation</span>}
                  </span> : <span className="muted block text-xs">Unranked</span>}
                  {row.screening_status && <span className="muted block text-xs">{screeningLabel(row.screening_status, row.screening_retry_at ?? row.screening_started_at ?? row.submitted_at)}</span>}
                </span>
              </Link>
            </li>)}
          </ul>}
      <Pagination page={page} hasNext={(data?.length ?? 0) > 15}
        href={pageHref} />
    </>}
  </>;
}

function Candidate({ row, rank, events }: { row: Application; rank?: number; events?: HiringEvent[] }) {
  const qualifications = row.shared_qualifications;
  const matched = row.compatibility?.breakdown.filter((item) => item.credit > 0) ?? [];
  const missing = row.compatibility?.breakdown.filter((item) => item.category === "missing") ?? [];
  const resume = `/employer/jobs/${row.job_id}/resumes/${row.applicant_id}`;
  const unmatched = (row.jobs?.required_skills ?? []).filter((skill) => !row.matched_skills.includes(skill));
  return <Panel className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold">{row.applicant_name}</h2>
        {qualifications?.headline && <p>{qualifications.headline}</p>}
        <p className="muted text-sm">{row.job_title} · Applied {listingDate(row.submitted_at)}</p>
        {rank !== undefined && <p className="text-sm font-semibold">Job rank {rank}</p>}
      </div>
      <ApplicationStatus status={row.status} />
    </div>
    {row.screening_status && <p className="muted text-sm">{screeningLabel(row.screening_status, row.screening_retry_at ?? row.screening_started_at ?? row.submitted_at)}
      {row.screening_status === "completed" && " · AI-extracted qualifications are provisional"}</p>}
    {row.screening_correction && <p className="whitespace-pre-wrap break-words text-sm"><strong>Applicant-reported correction</strong> {row.screening_correction}</p>}
    {row.screening_correction && row.compatibility?.version.endsWith("-resume") && <details className="space-y-2 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-blue-800">Verify a missing résumé skill</summary>
      <JobAction action={confirmScreeningSkill.bind(null, row.job_id, row.applicant_id)} label="Verify skill and update score" success="Score revised.">
        <label className="grid gap-1">Skill shown in the submitted PDF<input name="skill" required maxLength={80} className={controlClass} /></label>
        <label className="grid gap-1">Evidence and correction reason<textarea name="reason" required maxLength={1000} className={controlClass} /></label>
      </JobAction>
    </details>}
    {row.screening_status === "completed" && qualifications && <section className="space-y-2 rounded-md bg-slate-50 p-3 text-sm">
      <h3 className="font-semibold">Résumé screening summary</h3>
      <p className="muted">AI-extracted from the submitted PDF. Review the résumé to verify these qualifications.</p>
      {row.compatibility ? <dl className="grid gap-1 break-words">
        <div><dt className="font-semibold">Supported requirements</dt><dd>{matched.map(({ requirement }) => requirement).join(", ") || "No supporting evidence recorded"}</dd></div>
        <div><dt className="font-semibold">Requirements without evidence</dt><dd>{missing.map(({ requirement }) => requirement).join(", ") || "None across the scored criteria"}</dd></div>
      </dl> : <p>Résumé screening is available for manual review. This application has no shared ranking score.</p>}
    </section>}
    {row.compatibility ? <CompatibilityBreakdown value={row.compatibility} employer /> : !row.screening_status && <div className="space-y-1 rounded-md bg-slate-50 p-3 text-sm">
      <p className="font-semibold">Skill match: {row.matched_skills.length} of {row.required_skill_count}</p>
      {row.matched_skills.length > 0 && <p>Matched: {row.matched_skills.join(", ")}</p>}
      {unmatched.length > 0 && <p>Not matched: {unmatched.join(", ")}</p>}
      <p className="muted">This application has no shared compatibility score.</p>
    </div>}
    <details className="space-y-3">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-blue-800">Candidate details</summary>
      <a className="text-sm text-blue-800 underline" href={"mailto:" + row.contact_email}>{row.contact_email}</a>
      {qualifications ? <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="font-bold">{row.screening_status ? "Résumé skills" : "Confirmed profile skills"}</dt><dd>{qualifications.skills.join(", ") || "No skills listed"}</dd></div>
        <div><dt className="font-bold">Education</dt><dd>{qualifications.education.length ? <ul>{qualifications.education.map((item, index) =>
          <li key={index}>{[item.credential, item.field_of_study, item.institution].filter(Boolean).join(" · ")}</li>)}</ul> : "No education listed"}</dd></div>
        <div><dt className="font-bold">Work experience</dt><dd>{qualifications.experience.length ? <ul>{qualifications.experience.map((item, index) =>
          <li key={index}>{[item.job_title, item.employer, item.start_date && `${item.start_date.slice(0, 4)}–${item.end_date?.slice(0, 4) ?? "end date unspecified"}`].filter(Boolean).join(" · ")}</li>)}</ul> : "No work experience listed"}</dd></div>
        {!!qualifications.certifications?.length && <div><dt className="font-bold">Certifications</dt><dd>{qualifications.certifications.join(", ")}</dd></div>}
        {!!qualifications.projects?.length && <div><dt className="font-bold">Projects</dt><dd>{qualifications.projects.join(", ")}</dd></div>}
        {!!qualifications.reviewed_skills?.length && <div><dt className="font-bold">Employer-reviewed corrections</dt><dd>{qualifications.reviewed_skills.join(", ")}</dd></div>}
      </dl> : <p className="muted text-sm">This application did not include additional profile qualifications.</p>}
    </details>
    {row.share_profile_resume && <div className="flex flex-wrap gap-2">
      <a className="button outline" href={resume} target="_blank" rel="noopener noreferrer">{row.screening_status ? "View submitted resume" : "View shared profile resume"}</a>
      <a className="button outline" href={resume + "?download=1"}>Download PDF</a>
    </div>}
    <div className="flex flex-wrap items-start gap-2">
      {!events?.length && ["submitted", "shortlisted", "declined"].includes(row.status) &&
        (["submitted", "shortlisted", "declined"] as const).filter((value) => value !== row.status).map((value) => (
        <ConfirmedAction key={value} action={reviewApplication.bind(null, row.job_id, row.applicant_id, value)}
          label={value === "shortlisted" ? "Shortlist" : value === "declined" ? "Decline" : "Return to submitted"}
          description={"Change " + row.applicant_name + "’s application status?"} success="Application status updated." />
      ))}
      {row.status === "declined" && <ConfirmedAction action={hideDeclinedCandidate.bind(null, row.job_id, row.applicant_id)}
        label="Hide declined candidate" description="Hide this candidate from employer lists. The applicant keeps their application history."
        success="Candidate hidden." />}
    </div>
    {events && row.status !== "submitted" && (events.length > 0 || row.status === "shortlisted") &&
      <HiringActions job={row.job_id} applicant={row.applicant_id} status={row.status} events={events} />}
    {!events && <p role="alert">Hiring activity could not be loaded.</p>}
  </Panel>;
}
