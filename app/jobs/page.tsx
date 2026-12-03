import { PublicJobNavigation } from "@/components/jobs/PublicJobNavigation";
import { Footer } from "@/components/shared/Footer";
import { PageHeading, Panel, Pagination, ResultState } from "@/components/shared/Workspace";
import { JobSearch } from "@/components/jobs/JobSearch";
import { ListingCard } from "@/components/jobs/ListingCard";
import { getOpenJobs, jobFilters, type SearchParams } from "@/lib/jobs/search";

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filters = jobFilters(params);
  const { data, error, hasNext } = await getOpenJobs(params);
  const href = (page: number) => "/jobs?" + new URLSearchParams({ ...filters, page: String(page) });
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <PublicJobNavigation />
    <main id="main" className="section-tint min-h-[70vh] py-7">
      <div className="wrap max-w-6xl space-y-4">
        <PageHeading title="Find jobs" description="Search published opportunities and explore the skills employers are looking for." />
        <Panel><JobSearch filters={filters} /></Panel>
        <h2 className="text-lg font-bold">Open positions</h2>
        {error ? <ResultState error>Listings could not be loaded.</ResultState> : !data.length ?
          <ResultState>No open jobs match your search.</ResultState> :
          <ul className="grid gap-3 md:grid-cols-2">{data.map((job) => <li key={job.id}><ListingCard job={job} /></li>)}</ul>}
        {!error && <Pagination href={href} page={filters.page} hasNext={hasNext} />}
      </div>
    </main>
    <Footer />
  </>;
}
