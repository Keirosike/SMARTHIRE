import { JobEditor } from "@/components/employer/JobEditor";
import { employerWorkspace } from "@/lib/employer/recruitment";
import { ResultState } from "@/components/shared/Workspace";

export default async function Page() {
  const { ready, error } = await employerWorkspace();
  if (error) return <ResultState error>Your company could not be loaded.</ResultState>;
  return <JobEditor ready={ready} />;
}
