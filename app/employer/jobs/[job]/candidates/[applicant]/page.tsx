import { redirect } from "next/navigation";
import { CandidateWorkspace } from "@/components/employer/CandidateWorkspace";
import type { SearchParams } from "@/lib/jobs/search";

export default async function Page({ params, searchParams }: {
  params: Promise<{ job: string; applicant: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [review, search] = await Promise.all([params, searchParams]);
  if (search.scope === "shortlist") {
    const filters = new URLSearchParams();
    for (const key of ["q", "job", "page"]) {
      const value = search[key];
      if (typeof value === "string") filters.set(key, value);
    }
    redirect(`/employer/shortlisted/${encodeURIComponent(review.job)}/${encodeURIComponent(review.applicant)}?${filters}`);
  }
  return <CandidateWorkspace review={review} jobId={review.job} params={search} />;
}
