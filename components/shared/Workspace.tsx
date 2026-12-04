import Link from "next/link";
import type { ReactNode } from "react";

export const controlClass = "min-h-11 w-full min-w-0 rounded-md border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500";

export function PageHeading({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
    <div className="min-w-0">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      {description && <p className="muted mt-1 text-sm">{description}</p>}
    </div>
    {actions}
  </header>;
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={"min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 " + className}>{children}</div>;
}

export function WorkspaceSidebar({ children, label, sticky = false }: { children: ReactNode; label: string; sticky?: boolean }) {
  return <aside aria-label={label} className={"min-w-0 space-y-4" + (sticky ? " lg:sticky lg:top-24" : "")}>{children}</aside>;
}

export function ResultState({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <Panel><p role={error ? "alert" : undefined} className={error ? "text-red-800" : "muted"}>{children}</p></Panel>;
}

export function ApplicationStatus({ status }: { status: string }) {
  const labels: Record<string, string> = { submitted: "Submitted", shortlisted: "Shortlisted", declined: "Declined" };
  return <span className={"inline-block rounded-md px-2 py-1 text-xs font-semibold " + (
    status === "shortlisted" ? "bg-emerald-100 text-emerald-900" : status === "declined" ? "bg-slate-100 text-slate-800" : "bg-blue-100 text-blue-900"
  )}>{labels[status] ?? status}</span>;
}

export function Pagination({ page, hasNext, href }: { page: number; hasNext: boolean; href: (page: number) => string }) {
  if (page === 1 && !hasNext) return null;
  return <nav aria-label="Pagination" className="flex flex-wrap items-center gap-3">
    {page > 1 && <Link className="button outline" href={href(page - 1)} rel="prev">Previous</Link>}
    <span className="muted text-sm">Page {page}</span>
    {hasNext && <Link className="button outline" href={href(page + 1)} rel="next">Next</Link>}
  </nav>;
}

export function WorkspaceSkeleton({ embedded = false }: { embedded?: boolean }) {
  const Container = embedded ? "div" : "main";
  return <Container className={embedded ? "space-y-4" : "wrap space-y-4 py-8"} aria-busy="true">
    <p role="status">Loading…</p>
    <div aria-hidden="true" className="h-24 rounded-lg border border-slate-200 bg-slate-100" />
    <div aria-hidden="true" className="h-24 rounded-lg border border-slate-200 bg-slate-100" />
  </Container>;
}
