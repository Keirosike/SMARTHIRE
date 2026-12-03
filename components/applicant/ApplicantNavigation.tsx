"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Briefcase, ClipboardList, House, Menu, Sparkles, UserRound, X } from "lucide-react";
import { Logo } from "@/components/shared/Logo";

const links = [
  ["/applicant", "Home", House],
  ["/jobs", "Find Jobs", Briefcase],
  ["/applicant/applications", "My Applications", ClipboardList],
  ["/applicant/resume-analysis", "AI Resume Analysis", Sparkles],
  ["/applicant/profile", "My Profile", UserRound],
] as const;

export function ApplicantNavigation({ signOut }: { signOut: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  return <header className="site-header portal-site-header">
    <div className="wrap flex min-h-16 flex-wrap items-center justify-between gap-x-4 py-2" onKeyDown={(event) => {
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
        className={(open ? "flex" : "hidden") + " w-full flex-col gap-1 pt-2 lg:flex lg:w-auto lg:flex-row lg:flex-wrap lg:items-center lg:pt-0"}>
        {links.map(([url, label, Icon]) => <Link key={url} href={url} onClick={() => setOpen(false)}
          aria-current={pathname === url ? "page" : undefined}
          className="flex min-h-11 items-center gap-2 rounded-md px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 aria-[current=page]:bg-blue-50 aria-[current=page]:text-blue-900">
          <Icon size={16} aria-hidden="true" />{label}
        </Link>)}
        <details className="relative">
          <summary className="button outline cursor-pointer list-none px-3">Account</summary>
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
