"use client";

import { useState } from "react";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./Logo";

const links = [["Home", "/"], ["Find Jobs", "/jobs"], ["Hire Talent", "/employer-registration"], ["How It Works", "/#process"]];

export function Navbar({ dashboard }: { dashboard?: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return <header className="site-header" onKeyDown={(event) => {
    if (event.key === "Escape" && open) {
      setOpen(false);
      event.currentTarget.querySelector<HTMLButtonElement>(".menu-toggle")?.focus();
    }
  }}>
    <div className="wrap nav-inner">
      <Logo />
      <button className="menu-toggle" type="button" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
      <nav id="site-nav" className={open ? "nav-links is-open" : "nav-links"} aria-label="Main navigation">
        <div className="nav-items">
          {links.map(([label, href]) => <Link key={href} href={href} onClick={() => setOpen(false)}
            aria-current={pathname === href || (href === "/jobs" && pathname.startsWith("/jobs/")) ? "page" : undefined}>{label}</Link>)}
        </div>
        <div className="actions">
          {dashboard ? <Link className="button primary" href={dashboard} onClick={() => setOpen(false)}>Dashboard</Link> : <><Link className="button outline" href="/login" onClick={() => setOpen(false)}>Sign In</Link>
          <Link className="button primary" href="/signup" onClick={() => setOpen(false)}>Get Started</Link></>}
        </div>
      </nav>
    </div>
  </header>;
}
