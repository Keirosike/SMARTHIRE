"use client";

import Link from "next/link";

export function RouteError({ reset }: { reset: () => void }) {
  return <main className="wrap !max-w-3xl py-8">
    <div className="card space-y-4" role="alert">
      <h1 className="text-2xl font-semibold">This page could not be loaded</h1>
      <p>Try again or return to the SmartHire home page.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="button primary" onClick={reset}>Try again</button>
        <Link className="button outline" href="/">Return home</Link>
      </div>
    </div>
  </main>;
}
