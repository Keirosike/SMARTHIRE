import Link from "next/link";
import { adminWorkspace } from "@/lib/admin/workspace";
import { PageHeading, ResultState } from "@/components/shared/Workspace";
import { Statistics } from "@/components/shared/Statistics";
import { WorkspaceFilters } from "@/components/shared/WorkspaceFilters";
import { BriefcaseBusiness, ClipboardList, Users } from "lucide-react";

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
    <WorkspaceFilters href="/admin/users" q="" status="" options={[["active", "Active"], ["suspended", "Suspended"]]} label="Find an account" />
    {error ? <ResultState error>Monitoring data could not be loaded.</ResultState> : <Statistics items={metrics.map(([label, key]) => [label, counts?.[key]])} />}
    <section className="space-y-3">
      <h2 className="text-lg font-bold">Manage recruitment activity</h2>
      <div className="role-grid">
        {[
          { href: "/admin/users", label: "Manage users", description: "Review accounts and manage access.", Icon: Users },
          { href: "/admin/jobs", label: "Moderate jobs", description: "Review listings and their publication status.", Icon: BriefcaseBusiness },
          { href: "/admin/applications", label: "Monitor applications", description: "Track application activity and statuses.", Icon: ClipboardList },
        ].map(({ href, label, description, Icon }) => <article key={href} className="role-card space-y-3">
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-full bg-hire-pale text-hire-dark"><Icon size={18} /></span>
          <h3>{label}</h3>
          <p className="muted">{description}</p>
          <Link className="button primary" href={href}>Open <span className="sr-only">{label.toLowerCase()}</span></Link>
        </article>)}
      </div>
    </section>
  </>;
}
