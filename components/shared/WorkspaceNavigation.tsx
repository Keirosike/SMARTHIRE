"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DashboardDisclosure } from "./DashboardDisclosure";

export type WorkspaceLink = { href: string; label: string; match?: string };

export function WorkspaceNavigation({ title, links, horizontal = false }: { title: string; links: WorkspaceLink[]; horizontal?: boolean }) {
  const pathname = usePathname();
  const active = links.find((link) => link.href === pathname) ?? links.find(({ match }) => match && pathname.startsWith(match));
  if (horizontal) return <nav aria-label={title + " shortcuts"} className="hidden items-center gap-6 lg:flex">
    {links.map((item) => {
      const className = "flex min-h-11 items-center border-b-2 border-transparent px-1 text-sm text-hire-ink hover:text-hire aria-[current=page]:border-hire aria-[current=page]:font-semibold aria-[current=page]:text-hire";
      const current = item === active ? "page" : undefined;
      return item.label === "Dashboard" ?
        <a key={item.href} href="/dashboard" aria-current={current} className={className}>{item.label}</a> :
        <Link key={item.href} href={item.href} aria-current={current} className={className}>{item.label}</Link>;
    })}
  </nav>;
  return <>
    <p className="mb-3 hidden px-2 text-sm font-bold text-slate-700 lg:block">{title}</p>
    <DashboardDisclosure key={pathname} label={title + " menu"} defaultOpen={false}>
      <nav aria-label={title} className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
        {links.map((item) => <Link key={item.href} href={item.href} aria-current={item === active ? "page" : undefined}
          className="flex min-h-11 items-center rounded-md border-l-2 border-transparent px-2 text-sm text-hire-ink hover:bg-hire-pale aria-[current=page]:border-hire aria-[current=page]:bg-hire-pale aria-[current=page]:font-semibold aria-[current=page]:text-hire-dark">{item.label}</Link>)}
      </nav>
    </DashboardDisclosure>
  </>;
}
