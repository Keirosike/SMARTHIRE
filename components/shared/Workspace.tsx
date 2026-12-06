import Link from "next/link";
import type { ReactNode } from "react";
import { applicationStatuses } from "@/lib/jobs/hiring";

export const controlClass = "min-h-11 w-full min-w-0 rounded-md border border-slate-400 bg-white px-3 py-2 text-base text-hire-ink placeholder:text-hire-muted";

export function PageHeading({ title, description, actions, children }: {
  title: string; description?: string; actions?: ReactNode; children?: ReactNode;
}) {
  return <header className="workspace-hero mb-5 space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {description && <p className="mt-1 text-sm text-white">{description}</p>}
      </div>
      {actions}
    </div>
    {children}
  </header>;
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={"surface-card p-4 sm:p-5 " + className}>{children}</div>;
}

export function WorkspaceSidebar({ children, label, sticky = false }: { children: ReactNode; label: string; sticky?: boolean }) {
  return <aside aria-label={label} className={"min-w-0 space-y-4" + (sticky ? " lg:sticky lg:top-24" : "")}>{children}</aside>;
}

export function ResultState({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <Panel><p role={error ? "alert" : undefined} className={error ? "text-red-800" : "muted"}>{children}</p></Panel>;
}

export function ApplicationStatus({ status }: { status: string }) {
  const label = applicationStatuses.find(([value]) => value === status)?.[1];
  return <span className={"inline-block rounded-md px-2 py-1 text-xs font-semibold " + (
    status === "shortlisted" || status === "hired" ? "bg-emerald-100 text-emerald-900" : status === "declined" ? "bg-slate-100 text-slate-800" : "bg-blue-100 text-blue-900"
  )}>{label ?? status}</span>;
}

export function Pagination({ page, hasNext, href }: { page: number; hasNext: boolean; href: (page: number) => string }) {
  if (page === 1 && !hasNext) return null;
  return <nav aria-label="Pagination" className="flex flex-wrap items-center gap-3">
    {page > 1 && <Link className="button outline" href={href(page - 1)} rel="prev">Previous</Link>}
    <span className="muted text-sm">Page {page}</span>
    {hasNext && <Link className="button outline" href={href(page + 1)} rel="next">Next</Link>}
  </nav>;
}

export function SkeletonShape({ className = "" }: { className?: string }) {
  return <div className={"skeleton-shape " + className} aria-hidden="true" />;
}

export function WorkspaceSkeleton({ embedded = false, title = "Loading page…" }: {
  embedded?: boolean; title?: string;
}) {
  const Container = embedded ? "div" : "main";
  return <Container className={embedded ? "space-y-4" : "wrap space-y-4 py-8"} data-page-skeleton>
    <p className="sr-only" role="status">{title}</p>
    <div aria-hidden="true" className="workspace-hero space-y-3">
      <SkeletonShape className="h-6 w-2/5" />
      <SkeletonShape className="h-4 w-3/5" />
    </div>
    <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2">
      {[1, 2].map((card) => <Panel key={card} className="space-y-3">
        <SkeletonShape className="size-9" />
        <SkeletonShape className="h-5 w-3/5" />
        <SkeletonShape className="h-4 w-4/5" />
        <SkeletonShape className="h-4 w-1/2" />
      </Panel>)}
    </div>
  </Container>;
}
