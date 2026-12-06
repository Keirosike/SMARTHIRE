import { redirect } from "next/navigation";
import { PublicJobNavigation } from "@/components/jobs/PublicJobNavigation";
import { Footer } from "@/components/shared/Footer";
import { PageHeading, Panel, Pagination, ResultState } from "@/components/shared/Workspace";
import { JobFilters, JobSearch } from "@/components/jobs/JobSearch";
import { ListingCard } from "@/components/jobs/ListingCard";
import { getOpenJobs, jobFilters, jobSearchQuery, type SearchParams } from "@/lib/jobs/search";
import { getMyCompatibility } from "@/lib/jobs/compatibility";
import { DashboardDisclosure } from "@/components/shared/DashboardDisclosure";
import { publicMetadata } from "@/lib/seo";

export const maxDuration = 60;

export const metadata = publicMetadata("Find Jobs | SmartHire Agent", "Browse published job opportunities and filter by location, skills, and work arrangement.", "/jobs");

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filters = jobFilters(params);
  const { data, error, hasNext } = await getOpenJobs(params);
  const query = jobSearchQuery(filters).toString();
  const previouslySelected = data.find(({ id }) => id === params.selected);
  if (previouslySelected) redirect(`/jobs/${previouslySelected.id}?${query}`);
  const { scores, unavailable } = await getMyCompatibility(data.map(({ id }) => id));
  const href = (page: number) => "/jobs?" + jobSearchQuery(filters, page) + "#open-positions";
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <PublicJobNavigation />
    <main id="main" tabIndex={-1} className="section-tint min-h-[70vh] py-7">
      <div className="wrap !max-w-[1200px] space-y-4">
        <PageHeading title="Find jobs" description="Search published opportunities and explore the skills employers are looking for.">
          <Panel className="text-hire-ink"><JobSearch filters={filters} formId="job-search" /></Panel>
        </PageHeading>
        <div className="grid items-start gap-4 xl:grid-cols-[14rem_minmax(0,1fr)]">
          <aside aria-label="Job filters" className="min-w-0">
            <Panel className="space-y-3">
              <h2 className="hidden lg:block">Filters</h2>
              <DashboardDisclosure label="Filters" defaultOpen={Boolean(filters.type || filters.arrangement || filters.skill || filters.sort === "oldest")}>
                <JobFilters filters={filters} formId="job-search" />
              </DashboardDisclosure>
            </Panel>
          </aside>
          <div className="min-w-0 space-y-3">
            <h2 id="open-positions" tabIndex={-1} className="scroll-mt-24 text-xl font-semibold">Open positions</h2>
            {unavailable && <p className="muted text-sm" role="status">Compatibility previews are temporarily unavailable.</p>}
            {error ? <ResultState error>Listings could not be loaded.</ResultState> : !data.length ?
              <ResultState>No open jobs match your search.</ResultState> :
                <ul className="grid min-w-0 gap-3 sm:grid-cols-2">
                  {data.map((job) => <li key={job.id} className="min-w-0">
                    <ListingCard job={job} compact detailsHref={`/jobs/${job.id}?${query}`}
                      percentage={scores[job.id]?.breakdown.length ? scores[job.id].score : undefined} />
                  </li>)}
                </ul>}
            {!error && <Pagination href={href} page={filters.page} hasNext={hasNext} />}
          </div>
        </div>
      </div>
    </main>
    <Footer />
  </>;
}
