import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { employerWorkspace, recruitmentListingFields, type RecruitmentListing } from "@/lib/employer/recruitment";
import { RecruitmentDescription } from "@/components/jobs/RecruitmentDescription";
import { JobAction } from "@/components/jobs/JobAction";
import { publishDraft } from "@/app/jobs/actions";
import { PageHeading, Panel, ResultState } from "@/components/shared/Workspace";

export default async function Page({ params }: { params: Promise<{ job: string }> }) {
  const { job } = await params;
  const { client, company, owner, ready, error } = await employerWorkspace();
  if (error) return <ResultState error>Your company could not be loaded.</ResultState>;
  if (!owner || !company || !z.uuid().safeParse(job).success) notFound();
  const result = await client.from("jobs").select(recruitmentListingFields).eq("id", job).eq("company_id", company.id)
    .is("published_at", null).is("closed_at", null).maybeSingle<RecruitmentListing>();
  if (result.error) return <ResultState error>The preview could not be loaded.</ResultState>;
  const listing = result.data;
  if (!listing) notFound();
  return <>
    <PageHeading title="Draft preview" description="Only your company can see this preview." actions={<Link href={"/employer/jobs/" + job + "/edit"} className="button outline">Edit draft</Link>} />
    <Panel className="space-y-4">
      <h2 className="text-2xl font-bold">{listing.title}</h2>
      <p className="muted">{[listing.company_name, listing.location, listing.employment_type, listing.work_arrangement, listing.salary_label].filter(Boolean).join(" · ")}</p>
      <RecruitmentDescription job={listing} />
      <h3 className="font-semibold">Required skills</h3><p>{listing.required_skills.join(", ")}</p>
    </Panel>
    {ready && <JobAction action={publishDraft.bind(null, job)} label="Publish job" success="Job published." />}
  </>;
}
