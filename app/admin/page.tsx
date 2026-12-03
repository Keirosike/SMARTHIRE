import Link from "next/link";
import { adminWorkspace } from "@/lib/admin/workspace";
import { PageHeading, Panel, ResultState } from "@/components/shared/Workspace";
import { Statistics } from "@/components/shared/Statistics";

const metrics = [
  ["Total users", "users"], ["Applicants", "applicants"], ["Employers", "employers"], ["Companies", "companies"],
  ["Active jobs", "active_jobs"], ["Closed jobs", "closed_jobs"], ["Applications", "applications"],
  ["Shortlisted applications", "shortlisted"], ["Suspended accounts", "suspended"],
] as const;

export default async function Page() {
  const { client, verified } = await adminWorkspace();
  if (!verified) return null;
  const { data, error } = await client.rpc("admin_workspace", { section: "dashboard", search: "", filter: "", page_number: 1 });
  const counts = data as Record<string, number> | null;
  return <>
    <PageHeading title="Admin Dashboard" description="Monitor recruitment and manage account access." />
    {error ? <ResultState error>Monitoring data could not be loaded.</ResultState> : <Statistics items={metrics.map(([label, key]) => [label, counts?.[key]])} />}
    <Panel className="space-y-3">
      <h2 className="text-lg font-bold">Manage recruitment activity</h2>
      <div className="flex flex-wrap gap-2">
        <Link className="button outline" href="/admin/users">Manage users</Link>
        <Link className="button outline" href="/admin/jobs">Moderate jobs</Link>
        <Link className="button outline" href="/admin/applications">Monitor applications</Link>
      </div>
    </Panel>
  </>;
}
