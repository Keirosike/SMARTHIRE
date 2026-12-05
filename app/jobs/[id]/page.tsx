import Link from "next/link";
import { JobDetails } from "@/components/jobs/JobDetails";
import { PublicJobNavigation } from "@/components/jobs/PublicJobNavigation";
import { getPublicJob } from "@/lib/jobs/public-detail";
import { publicMetadata } from "@/lib/seo";

export const maxDuration = 60;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await getPublicJob(id);
  const job = result?.data;
  if (!job) return { title: "Job unavailable | SmartHire Agent", robots: { index: false } };
  return publicMetadata(job.title + " at " + job.company_name + " | SmartHire Agent",
    job.description.replace(/\s+/g, " ").trim().slice(0, 160), "/jobs/" + id);
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <PublicJobNavigation />
    <main id="main" tabIndex={-1} className="wrap max-w-4xl space-y-4 py-7">
      <Link className="button outline" href="/jobs">Back to jobs</Link>
      <JobDetails id={id} />
    </main>
  </>;
}
