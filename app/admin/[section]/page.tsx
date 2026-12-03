import Link from "next/link";
import { notFound } from "next/navigation";
import { adminSections, adminWorkspace } from "@/lib/admin/workspace";
import { listingDate, pageParam, textParam, type SearchParams } from "@/lib/jobs/search";
import { ApplicationStatus, PageHeading, Panel, Pagination, ResultState } from "@/components/shared/Workspace";
import { WorkspaceFilters } from "@/components/shared/WorkspaceFilters";
import { ConfirmedAction } from "@/components/shared/ConfirmedAction";
import { Statistics } from "@/components/shared/Statistics";
import { setAccountStatus, moderateJob } from "../actions";

type AdminRow = {
  id?: string; display_name?: string; role?: string; account_status?: string; created_at?: string; email_verified?: boolean;
  headline?: string; location?: string; company_name?: string; name?: string; industry?: string; description?: string; website?: string;
  owner_name?: string; complete?: boolean; listings?: number; status?: string; title?: string; published_at?: string;
  closed_at?: string; job_title?: string; submitted_at?: string;
};

const accountStatuses = [["active", "Active"], ["suspended", "Suspended"]] as const;
const jobStatuses = [["published", "Published"], ["draft", "Draft"], ["closed", "Closed"], ["paused", "Paused"], ["expired", "Expired"]] as const;
const applicationStatuses = [["submitted", "Submitted"], ["shortlisted", "Shortlisted"], ["declined", "Declined"]] as const;

export default async function Page({ params, searchParams }: {
  params: Promise<{ section: string }>; searchParams: Promise<SearchParams>;
}) {
  const { client, verified } = await adminWorkspace();
  if (!verified) return null;
  const { section } = await params;
  const menu = adminSections.find(([id]) => id === section);
  if (!menu) notFound();
  const search = await searchParams;
  const q = textParam(search.q);
  const options = section === "jobs" ? jobStatuses : section === "applications" ? applicationStatuses : accountStatuses;
  const status = options.find(([value]) => value === search.status)?.[0] ?? "";
  const page = pageParam(search.page);
  const href = "/admin/" + section;
  const [result, counts] = await Promise.all([
    client.rpc("admin_workspace", { section, search: q, filter: status, page_number: page }),
    section === "applications" ? client.rpc("admin_workspace", { section: "dashboard", search: "", filter: "", page_number: 1 }) : null,
  ]);
  const accounts = ["users", "applicants", "employers"].includes(section);
  const rows = result.data as AdminRow[] | null;
  const stats = counts?.data as Record<string, number> | undefined;
  return <>
    <PageHeading title={menu[1]} description={section === "applications" ? "Review activity and application statuses across the platform." : undefined} />
    {stats && <Statistics items={[["All applications", stats.applications], ["Submitted", stats.submitted], ["Shortlisted", stats.shortlisted], ["Declined", stats.declined]]} />}
    <WorkspaceFilters href={href} q={q} status={status} options={options} label={"Filter " + section} />
    {result.error ? <ResultState error>Management records could not be loaded.</ResultState> :
      !rows?.length ? <ResultState>No records match your filters.</ResultState> :
        <ul className="grid gap-3">{rows.slice(0, 15).map((row, index) => <li key={row.id ?? index}>
          <Panel className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <h2 className="text-lg font-bold">{row.display_name || row.name || row.title || row.job_title || "Unnamed account"}</h2>
              {accounts && <>
                <p className="muted capitalize">{row.role} · {row.account_status}</p>
                <p className="text-sm">{row.email_verified ? "Email confirmed" : "Email confirmation pending"}{row.created_at && " · Registered " + listingDate(row.created_at)}</p>
                {row.headline && <p>{row.headline}</p>}
                {row.company_name && <p>{row.company_name}</p>}
              </>}
              {section === "companies" && <>
                <p>{[row.industry, row.location].filter(Boolean).join(" · ")}</p>
                <p className="muted text-sm">Owner {row.owner_name || "Unavailable"}{row.account_status && " · " + row.account_status}</p>
                <p className="text-sm">{row.complete ? "Profile complete" : "Profile incomplete"} · {row.listings ?? 0} listings</p>
                {row.description && <p className="text-sm">{row.description}</p>}
                {row.website && /^https?:\/\//i.test(row.website) && <a className="text-sm text-blue-800 underline" href={row.website}>Company website</a>}
                {row.name && <Link href={"/admin/jobs?" + new URLSearchParams({ q: row.name })} className="block text-sm text-blue-800 underline">Find company listings</Link>}
              </>}
              {accounts && row.location && <p className="muted text-sm">{row.location}</p>}
              {(section === "jobs" || section === "applications") && <p className="muted">{row.company_name}</p>}
              {section === "jobs" && <p className="capitalize text-sm">{row.status}{row.published_at && " · Posted " + listingDate(row.published_at)}</p>}
              {section === "applications" && <>
                <ApplicationStatus status={row.status ?? ""} />
                {row.submitted_at && <p className="muted text-sm">Applied {listingDate(row.submitted_at)}</p>}
              </>}
            </div>
            {accounts && row.id && ["applicant", "employer"].includes(row.role ?? "") && ["active", "suspended"].includes(row.account_status ?? "") && (
              <ConfirmedAction action={setAccountStatus.bind(null, row.id, row.account_status === "active" ? "suspended" : "active")}
                label={row.account_status === "active" ? "Suspend account" : "Restore account"}
                description={row.account_status === "active" ? "This account will lose access to protected recruitment features." : "This account will regain access permitted by its role."}
                success="Account status updated." />
            )}
            {section === "jobs" && row.id && row.published_at && !row.closed_at && (
              <ConfirmedAction action={moderateJob.bind(null, row.id)} label="Close job"
                description="This removes the listing from public search and stops new applications." success="Listing closed." />
            )}
          </Panel>
        </li>)}</ul>}
    {!result.error && <Pagination page={page} hasNext={(rows?.length ?? 0) > 15}
      href={(next) => href + "?" + new URLSearchParams({ q, status, page: String(next) })} />}
  </>;
}
