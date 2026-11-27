"use client";

import { useState } from "react";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { Logo } from "./Logo";

const links = [["Home", "#home"], ["Find Jobs", "#jobs"], ["For Employers", "#employers"], ["How It Works", "#process"], ["About Us", "#about"]];

export function Navbar() {
  const [open, setOpen] = useState(false);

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
          {links.map(([label, href]) => <a key={href} href={href} onClick={() => setOpen(false)}>{label}</a>)}
        </div>
        <div className="actions">
          <Link className="button outline" href="/login" onClick={() => setOpen(false)}>Sign In</Link>
          <Link className="button primary" href="/signup" onClick={() => setOpen(false)}>Get Started</Link>
        </div>
      </nav>
    </div>
  </header>;
}