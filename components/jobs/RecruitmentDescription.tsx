import { listingDate } from "@/lib/jobs/search";

export const qualificationSections = [
  ["responsibilities", "Responsibilities"], ["required_qualifications", "Required qualifications"],
  ["preferred_qualifications", "Preferred qualifications"], ["education_requirements", "Education requirements"],
  ["experience_requirements", "Experience requirements"],
] as const;

type Description = Partial<Record<(typeof qualificationSections)[number][0], string | null>> & {
  description: string; application_deadline?: string | null;
};

export function RecruitmentDescription({ job }: { job: Description }) {
  return <>
    <p className="whitespace-pre-wrap">{job.description}</p>
    {qualificationSections.map(([key, label]) => job[key] && <section className="space-y-2" key={key}>
      <h2 className="text-lg font-semibold">{label}</h2><p className="whitespace-pre-wrap">{job[key]}</p>
    </section>)}
    {job.application_deadline && <p className="text-sm font-semibold">Applications close at the end of <time dateTime={job.application_deadline}>
      {listingDate(job.application_deadline + "T00:00:00+08:00")}</time> (Philippine time).</p>}
  </>;
}
