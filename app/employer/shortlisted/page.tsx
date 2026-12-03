import { CandidateWorkspace } from "@/components/employer/CandidateWorkspace";
import type { SearchParams } from "@/lib/jobs/search";

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <CandidateWorkspace shortlist params={await searchParams} />;
}
