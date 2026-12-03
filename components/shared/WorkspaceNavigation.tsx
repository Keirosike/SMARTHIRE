"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DashboardDisclosure } from "./DashboardDisclosure";

export type WorkspaceLink = { href: string; label: string; match?: string };

export function WorkspaceNavigation({ title, links }: { title: string; links: WorkspaceLink[] }) {
  const pathname = usePathname();
  const active = links.find((link) => link.href === pathname) ?? links.find(({ match }) => match && pathname.startsWith(match));
  return <>
    <p className="mb-3 hidden px-2 text-sm font-bold text-slate-700 lg:block">{title}</p>
    <DashboardDisclosure key={pathname} label={title + " menu"} defaultOpen={false}>
      <nav aria-label={title} className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
        {links.map((item) => <Link key={item.href} href={item.href} aria-current={item === active ? "page" : undefined}
          className="flex min-h-11 items-center rounded-md px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 aria-[current=page]:bg-blue-50 aria-[current=page]:text-blue-900">{item.label}</Link>)}
      </nav>
    </DashboardDisclosure>
  </>;
}
