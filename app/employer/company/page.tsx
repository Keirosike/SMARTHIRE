import Link from "next/link";
import { employerWorkspace } from "@/lib/employer/recruitment";
import { companyLogoBucket, companyLogoFilename } from "@/lib/employer/server";
import { CompanyLogo } from "@/components/employer/CompanyLogo";
import { PageHeading, Panel, ResultState } from "@/components/shared/Workspace";

export default async function Page() {
  const { client, company, owner, ready, error } = await employerWorkspace();
  if (error) return <ResultState error>Your company profile could not be loaded.</ResultState>;
  if (!company) return <>
    <PageHeading title="Company profile" />
    <Panel className="space-y-3"><p>Add company details to start recruiting.</p>
      <Link className="button primary" href="/employer/company/edit">Start company setup</Link></Panel>
  </>;
  const [logo, jobs] = await Promise.all([
    client.storage.from(companyLogoBucket).list(company.id, { search: companyLogoFilename }),
    client.from("jobs").select("id, title, location, closed_at, application_deadline").eq("company_id", company.id)
      .not("published_at", "is", null).order("published_at", { ascending: false }).limit(12),
  ]);
  const entries = [["Industry", company.industry], ["Location", company.location], ["Contact email", company.contact_email],
    ["Contact phone", company.contact_phone]];
  return <>
    <PageHeading title="Company profile" actions={owner && <Link className="button primary" href="/employer/company/edit">
      {ready ? "Edit company profile" : "Continue company setup"}
    </Link>} />
    <Panel className="space-y-4 border-t-4 border-t-blue-700">
      <h2 className="text-2xl font-bold">{company.name}</h2>
      {company.description && <p className="whitespace-pre-wrap">{company.description}</p>}
      <dl className="grid gap-3 sm:grid-cols-2">
        {entries.map(([label, value]) => value && <div key={label}><dt className="muted text-sm">{label}</dt><dd>{value}</dd></div>)}
        {company.website && /^https?:\/\//i.test(company.website) && <div>
          <dt className="muted text-sm">Website</dt><dd><a className="text-blue-800 underline" href={company.website}>{company.website}</a></dd>
        </div>}
      </dl>
    </Panel>
    <CompanyLogo hasLogo={logo.data?.some(({ name }) => name === companyLogoFilename) ?? false} storageAvailable={!logo.error} canEdit={false} />
    <Panel className="space-y-3">
      <h2 className="text-lg font-bold">Published job listings</h2>
      {jobs.error ? <p role="alert">Listings could not be loaded.</p> : jobs.data?.length ? <ul className="divide-y divide-slate-200">
        {jobs.data.map((job) => <li key={job.id} className="py-2"><strong>{job.title}</strong>
          <p className="muted text-sm">{job.location}{job.closed_at ? " · Closed" : ""}</p>
          {owner && ready && <Link className="text-sm text-blue-800 underline" href={"/employer/jobs/" + job.id + "/candidates"}>Review candidates</Link>}
        </li>)}
      </ul> : <p className="muted">No published listings yet.</p>}
    </Panel>
  </>;
}
