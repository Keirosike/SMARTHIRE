import { CandidateWorkspace } from "@/components/employer/CandidateWorkspace";
import type { SearchParams } from "@/lib/jobs/search";

export default async function Page({ params, searchParams }: { params: Promise<{ job: string }>; searchParams: Promise<SearchParams> }) {
  const { job } = await params;
  return <CandidateWorkspace jobId={job} params={await searchParams} />;
}
