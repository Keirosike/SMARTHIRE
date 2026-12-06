import Link from "next/link";
import { PageHeading, Panel, ResultState } from "@/components/shared/Workspace";
import { ProfileForm, type ProfileField } from "@/components/applicant/ProfileForm";
import { editJobListing, saveJobDraft, publishDraft } from "@/app/jobs/actions";
import { JobAction } from "@/components/jobs/JobAction";
import { employmentTypes, maxJobSkills, workArrangements } from "@/lib/jobs/metadata";
import { qualificationSections } from "@/components/jobs/RecruitmentDescription";
import type { RecruitmentListing } from "@/lib/employer/recruitment";

const fields: ProfileField[] = [
  { name: "title", label: "Job title", required: true, maxLength: 160 },
  { name: "location", label: "Location", required: true, maxLength: 160 },
  { name: "employment_type", label: "Employment type", options: employmentTypes },
  { name: "work_arrangement", label: "Work arrangement", options: workArrangements },
  { name: "salary_label", label: "Salary or range with period", maxLength: 120 },
  { name: "application_deadline", label: "Application deadline (Philippine time)", type: "date" },
  { name: "description", label: "Job description", type: "textarea", required: true, maxLength: 6000 },
  { name: "skills", label: `Required skills (1–${maxJobSkills}, comma-separated)`, required: true, maxLength: maxJobSkills * 82 - 2 },
  ...qualificationSections.map(([name, label], index): ProfileField => ({ name, label, type: "textarea", maxLength: index < 3 ? 4000 : 1000 })),
  { name: "show_company_logo", label: "Public listing logo", options: ["Keep private", "Show on this listing"] },
];
const requiredFields = fields.map((field) => ({ ...field, required: true }));

export function JobEditor({ job, ready }: { job?: RecruitmentListing; ready: boolean }) {
  const published = !!job?.published_at;
  const action = job?.published_at ? editJobListing.bind(null, job.id) : saveJobDraft.bind(null, job?.id ?? null);
  const values = job ? { ...job, skills: job.required_skills.join(", "), required_skills: undefined,
    show_company_logo: job.show_company_logo ? "Show on this listing" : "Keep private" } : { show_company_logo: "Show on this listing" };
  return <>
    <PageHeading title={published ? "Edit job listing" : job ? "Edit job draft" : "Post a job"}
      description={published ? "Update the job details and application requirements." : "Save your listing as a draft to preview it before publishing."}
      actions={<Link className="button outline" href="/employer/jobs">Manage jobs</Link>} />
    {!ready ? <ResultState>Complete your <Link className="text-blue-800 underline" href="/employer/company">company profile</Link> to edit and publish listings.</ResultState> :
      <Panel><ProfileForm action={action} fields={job ? fields : requiredFields} values={values} label={published ? "Save listing changes" : job ? "Save draft changes" : "Save new draft"} /></Panel>}
    {job && !published && ready && <Panel className="flex flex-wrap items-start gap-3">
      <Link href={"/employer/jobs/" + job.id + "/preview"} className="button outline">Preview draft</Link>
      <JobAction action={publishDraft.bind(null, job.id)} label="Publish job" success="Job published." />
    </Panel>}
  </>;
}
