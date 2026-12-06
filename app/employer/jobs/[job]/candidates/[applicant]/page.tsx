import { CandidateWorkspace } from "@/components/employer/CandidateWorkspace";
import type { SearchParams } from "@/lib/jobs/search";

export default async function Page({ params, searchParams }: {
  params: Promise<{ job: string; applicant: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [review, search] = await Promise.all([params, searchParams]);
  return <CandidateWorkspace review={review} jobId={search.scope === "shortlist" ? undefined : review.job}
    shortlist={search.scope === "shortlist"} params={search} />;
}
