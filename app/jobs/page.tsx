import { PublicJobNavigation } from "@/components/jobs/PublicJobNavigation";
import { Footer } from "@/components/shared/Footer";
import { PageHeading, Panel, Pagination, ResultState } from "@/components/shared/Workspace";
import { JobFilters, JobSearch } from "@/components/jobs/JobSearch";
import { ListingCard } from "@/components/jobs/ListingCard";
import { getOpenJobs, jobFilters, type SearchParams } from "@/lib/jobs/search";
import { getMyCompatibility } from "@/lib/jobs/compatibility";
import { JobDetails } from "@/components/jobs/JobDetails";
import { DashboardDisclosure } from "@/components/shared/DashboardDisclosure";
import { publicMetadata } from "@/lib/seo";

export const maxDuration = 60;

export const metadata = publicMetadata("Find Jobs | SmartHire Agent", "Browse published job opportunities and filter by location, skills, and work arrangement.", "/jobs");

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filters = jobFilters(params);
  const { data, error, hasNext } = await getOpenJobs(params);
  const { scores, unavailable } = await getMyCompatibility(data.map(({ id }) => id));
  const href = (page: number) => "/jobs?" + new URLSearchParams({ ...filters, page: String(page), size: String(filters.size) });
  const selected = data.find(({ id }) => id === params.selected) ?? data[0];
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
            <h2 className="text-xl font-semibold">Open positions</h2>
            {unavailable && <p className="muted text-sm" role="status">Compatibility previews are temporarily unavailable.</p>}
            {error ? <ResultState error>Listings could not be loaded.</ResultState> : !selected ?
              <ResultState>No open jobs match your search.</ResultState> :
              <div className="grid items-start gap-4 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,1.65fr)]">
                <ul className="grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                  {data.map((job) => <li key={job.id} className="min-w-0">
                    <ListingCard job={job} selected={job.id === selected.id} selectionHref={href(filters.page) + "&selected=" + job.id}
                      percentage={scores[job.id]?.breakdown.length ? scores[job.id].score : undefined} />
                  </li>)}
                </ul>
                <section aria-label="Selected job details" className="hidden min-w-0 lg:block">
                  <JobDetails id={selected.id} preview={{ score: scores[selected.id], unavailable }} />
                </section>
              </div>}
            {!error && <Pagination href={href} page={filters.page} hasNext={hasNext} />}
          </div>
        </div>
      </div>
    </main>
    <Footer />
  </>;
}
