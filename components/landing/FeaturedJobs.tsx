import Link from "next/link";
import { getFeaturedJobs } from "@/lib/jobs/featured";
import { ListingCard } from "@/components/jobs/ListingCard";
import { ResultState } from "@/components/shared/Workspace";

export async function FeaturedJobs() {
  const { data, error } = await getFeaturedJobs();
  return <section className="section-tint py-8 sm:py-10" id="jobs" aria-labelledby="recent-listings">
    <div className="wrap max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="recent-listings" className="text-2xl font-bold">Recently posted jobs</h2>
        <Link className="button outline" href="/jobs">Browse all jobs</Link>
      </div>
      {error ? <ResultState error>Recent listings could not be loaded.</ResultState> : !data.length ?
        <ResultState>No open listings yet.</ResultState> :
        <ul className="grid gap-3 md:grid-cols-3">{data.map((job) => <li key={job.id}><ListingCard job={job} /></li>)}</ul>}
    </div>
  </section>;
}
