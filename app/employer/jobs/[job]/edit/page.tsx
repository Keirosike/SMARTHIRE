import { notFound } from "next/navigation";
import { z } from "zod";
import { JobEditor } from "@/components/employer/JobEditor";
import { employerWorkspace, recruitmentListingFields, type RecruitmentListing } from "@/lib/employer/recruitment";
import { ResultState } from "@/components/shared/Workspace";

export default async function Page({ params }: { params: Promise<{ job: string }> }) {
  const { job } = await params;
  const { client, company, owner, ready, error } = await employerWorkspace();
  if (error) return <ResultState error>Your company could not be loaded.</ResultState>;
  if (!owner || !company || !z.uuid().safeParse(job).success) notFound();
  const result = await client.from("jobs").select(recruitmentListingFields).eq("id", job).eq("company_id", company.id)
    .is("published_at", null).is("closed_at", null).maybeSingle<RecruitmentListing>();
  if (result.error) return <ResultState error>The draft could not be loaded.</ResultState>;
  if (!result.data) notFound();
  return <JobEditor job={result.data} ready={ready} />;
}
