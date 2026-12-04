"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Briefcase, ClipboardList, House, Menu, Sparkles, UserRound, X } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { WorkspaceNavigation } from "@/components/shared/WorkspaceNavigation";

const links = [
  ["/applicant", "Home", House],
  ["/jobs", "Find Jobs", Briefcase],
  ["/applicant/applications", "My Applications", ClipboardList],
  ["/applicant/resume-analysis", "AI Resume Analysis", Sparkles],
  ["/applicant/profile", "My Profile", UserRound],
] as const;

export function ApplicantWorkspaceSidebar() {
  return <aside className="navigation-card hidden lg:sticky lg:top-24 lg:block">
    <WorkspaceNavigation title="Applicant workspace" links={[
      ...links.map(([href, label]) => ({ href, label, match: href === "/applicant/profile" ? "/applicant/profile/" : undefined })),
      { href: "/applicant/settings", label: "Account Settings" },
    ]} />
  </aside>;
}

export function ApplicantNavigation({ signOut }: { signOut: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  return <header className="site-header portal-site-header">
    <div className="wrap flex min-h-14 flex-wrap items-center justify-between gap-x-4 py-1" onKeyDown={(event) => {
      if (event.key !== "Escape") return;
      const dropdown = event.currentTarget.querySelector("details[open]");
      if (dropdown) {
        dropdown.removeAttribute("open");
        dropdown.querySelector("summary")?.focus();
      } else if (open) {
        setOpen(false);
        toggle.current?.focus();
      }
    }}>
      <Logo />
      <button ref={toggle} type="button" className="button outline px-3 lg:hidden" aria-label={open ? "Close workspace menu" : "Open workspace menu"}
        aria-expanded={open} aria-controls="applicant-navigation" onClick={() => setOpen(!open)}>
        {open ? <X size={20} /> : <Menu size={20} />}
      </button>
      <nav id="applicant-navigation" aria-label="Applicant navigation"
        className={(open ? "applicant-menu-open flex" : "hidden") + " w-full flex-col gap-1 lg:flex lg:w-auto lg:flex-row lg:flex-wrap lg:items-center"}>
        {links.map(([url, label, Icon]) => <Link key={url} href={url} onClick={() => setOpen(false)}
          aria-current={pathname === url ? "page" : undefined}
          className="flex min-h-11 items-center gap-2 border-b-2 border-transparent px-2.5 text-sm text-hire-ink hover:bg-hire-pale aria-[current=page]:border-hire aria-[current=page]:text-hire-dark">
          <Icon size={16} aria-hidden="true" />{label}
        </Link>)}
        <details className="relative">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-2 text-sm font-semibold">
            <span className="grid size-8 place-items-center rounded-full bg-hire-pale text-hire-dark"><UserRound size={16} aria-hidden="true" /></span>
            Account
          </summary>
          <div className="z-20 mt-1 grid w-full gap-1 rounded-md border border-slate-200 bg-white p-2 lg:absolute lg:right-0 lg:w-48">
            <Link className="flex min-h-11 items-center px-2 text-sm font-semibold hover:bg-slate-100" href="/applicant/settings"
              onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); setOpen(false); }}>Account Settings</Link>
            {signOut}
          </div>
        </details>
      </nav>
    </div>
  </header>;
}
