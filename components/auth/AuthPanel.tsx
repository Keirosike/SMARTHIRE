import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/shared/Logo";

const accountLinks = [
  ["/login", "Sign in"],
  ["/signup", "Applicant registration"],
  ["/employer-registration", "Employer registration"],
] as const;

export function AuthPanel({ title, description, children, signIn = false, accountPage }: {
  title: string; description: string; children: ReactNode; signIn?: boolean;
  accountPage?: "/signup" | "/employer-registration";
}) {
  return <div className={signIn ? "auth-shell sign-in-shell min-h-svh" : "auth-shell min-h-svh"}>
    <header className="border-b border-slate-200 bg-white">
      <div className="wrap flex min-h-16 flex-wrap items-center justify-between gap-2 py-2">
        <Logo />
        <Link href="/jobs" className="inline-flex min-h-11 items-center rounded-md px-2 text-sm font-semibold text-blue-900 hover:bg-blue-50">Find jobs</Link>
      </div>
    </header>
    <main className={"auth-page" + (accountPage ? " auth-account-layout" : "")}>
      <section className="auth-panel" aria-labelledby="auth-title">
        <header className="auth-heading workspace-hero">
          <h1 id="auth-title">{title}</h1>
          <p className="mt-1">{description}</p>
        </header>
        {children}
      </section>
      {accountPage && <aside className="navigation-card auth-account-nav">
        <nav aria-label="SmartHire account options">
          <h2 className="px-2 text-sm font-semibold">Account options</h2>
          <ul className="mt-2 space-y-1">
            {accountLinks.map(([href, label]) => <li key={href}>
              <Link href={href} aria-current={href === accountPage ? "page" : undefined}
                className="flex min-h-11 items-center rounded-lg px-2 text-sm text-hire-ink hover:bg-hire-pale aria-[current=page]:bg-hire-pale aria-[current=page]:font-semibold aria-[current=page]:text-hire-dark">
                {label}
              </Link>
            </li>)}
          </ul>
        </nav>
      </aside>}
    </main>
  </div>;
}
