import { PublicJobNavigation } from "@/components/jobs/PublicJobNavigation";
import { Footer } from "@/components/shared/Footer";
import { PageHeading, Panel, Pagination, ResultState } from "@/components/shared/Workspace";
import { JobSearch } from "@/components/jobs/JobSearch";
import { ListingCard } from "@/components/jobs/ListingCard";
import { getOpenJobs, jobFilters, type SearchParams } from "@/lib/jobs/search";
import { getMyCompatibility } from "@/lib/jobs/compatibility";
import { CompatibilityBreakdown } from "@/components/jobs/CompatibilityBreakdown";

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filters = jobFilters(params);
  const { data, error, hasNext } = await getOpenJobs(params);
  const { scores, unavailable } = await getMyCompatibility(data.map(({ id }) => id));
  const href = (page: number) => "/jobs?" + new URLSearchParams({ ...filters, page: String(page) });
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <PublicJobNavigation />
    <main id="main" tabIndex={-1} className="section-tint min-h-[70vh] py-7">
      <div className="wrap max-w-6xl space-y-4">
        <PageHeading title="Find jobs" description="Search published opportunities and explore the skills employers are looking for." />
        <Panel><JobSearch filters={filters} /></Panel>
        <h2 className="text-lg font-bold">Open positions</h2>
        {unavailable && <p className="muted text-sm" role="status">Compatibility previews are temporarily unavailable.</p>}
        {error ? <ResultState error>Listings could not be loaded.</ResultState> : !data.length ?
          <ResultState>No open jobs match your search.</ResultState> :
          <ul className="grid gap-3 md:grid-cols-2">{data.map((job) => <li key={job.id} className="min-w-0 space-y-2">
            <ListingCard job={job} />{scores[job.id] && <CompatibilityBreakdown value={scores[job.id]} />}
          </li>)}</ul>}
        {!error && <Pagination href={href} page={filters.page} hasNext={hasNext} />}
      </div>
    </main>
    <Footer />
  </>;
}
