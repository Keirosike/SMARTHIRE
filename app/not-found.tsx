import Link from "next/link";
import { Navbar } from "@/components/shared/Navbar";
import { PageHeading, Panel } from "@/components/shared/Workspace";

export default function NotFound() {
  return <>
    <Navbar />
    <main className="wrap !max-w-3xl py-8">
      <PageHeading title="This page could not be found." />
      <Panel className="flex flex-wrap gap-3">
        <Link className="button primary" href="/jobs">Browse jobs</Link>
        <Link className="button outline" href="/">Return home</Link>
      </Panel>
    </main>
  </>;
}
