import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/shared/Logo";

export function AuthPanel({ title, description, children, signIn = false }: {
  title: string; description: string; children: ReactNode; signIn?: boolean;
}) {
  return <div className={signIn ? "auth-shell sign-in-shell min-h-svh" : "auth-shell min-h-svh"}>
    <header className="border-b border-slate-200 bg-white">
      <div className="wrap flex min-h-16 flex-wrap items-center justify-between gap-2 py-2">
        <Logo />
        <Link href="/jobs" className="inline-flex min-h-11 items-center rounded-md px-2 text-sm font-semibold text-blue-900 hover:bg-blue-50">Find jobs</Link>
      </div>
    </header>
    <main className="auth-page">
      <section className="auth-panel" aria-labelledby="auth-title">
        <header className="auth-heading workspace-hero">
          <h1 id="auth-title">{title}</h1>
          <p className="mt-1">{description}</p>
        </header>
        {children}
      </section>
    </main>
  </div>;
}
