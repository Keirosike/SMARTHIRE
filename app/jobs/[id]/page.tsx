import Link from "next/link";
import { JobDetails } from "@/components/jobs/JobDetails";
import { PublicJobNavigation } from "@/components/jobs/PublicJobNavigation";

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
