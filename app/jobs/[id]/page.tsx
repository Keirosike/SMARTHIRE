import Link from "next/link";
import { JobDetails } from "@/components/jobs/JobDetails";
import { PublicJobNavigation } from "@/components/jobs/PublicJobNavigation";
import { getPublicJob } from "@/lib/jobs/public-detail";
import { publicMetadata } from "@/lib/seo";
import { jobFilters, jobSearchQuery, type SearchParams } from "@/lib/jobs/search";

export const maxDuration = 60;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await getPublicJob(id);
  const job = result?.data;
  if (!job) return { title: "Job unavailable | SmartHire Agent", robots: { index: false } };
  return publicMetadata(job.title + " at " + job.company_name + " | SmartHire Agent",
    job.description.replace(/\s+/g, " ").trim().slice(0, 160), "/jobs/" + id);
}

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const back = Object.keys(search).length ? "/jobs?" + jobSearchQuery(jobFilters(search)) + "#open-positions" : "/jobs";
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <PublicJobNavigation />
    <main id="main" tabIndex={-1} className="wrap max-w-4xl space-y-4 py-7">
      <Link className="button outline" href={back}>Back to jobs</Link>
      <JobDetails id={id} />
    </main>
  </>;
}
