import type { ReactNode } from "react";
import { Logo } from "./Logo";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { WorkspaceNavigation, type WorkspaceLink } from "./WorkspaceNavigation";

export function RecruitmentLayout({ title, links, children }: { title: string; links?: WorkspaceLink[]; children: ReactNode }) {
  return <div className="section-tint min-h-screen">
    <a href="#workspace-content" className="skip">Skip to workspace content</a>
    <header className="border-b border-slate-200 bg-white">
      <div className="wrap flex min-h-16 flex-wrap items-center justify-between gap-2 py-2">
        <Logo />
        <SignOutForm />
      </div>
    </header>
    <div className={"wrap grid items-start gap-4 py-5 lg:py-7 " + (links ? "lg:grid-cols-[13rem_minmax(0,1fr)]" : "")}>
      {links && <aside className="min-w-0 rounded-lg border border-slate-200 bg-white p-3 lg:sticky lg:top-5">
        <WorkspaceNavigation title={title} links={links} />
      </aside>}
      <main id="workspace-content" tabIndex={-1} className="min-w-0 space-y-4">{children}</main>
    </div>
  </div>;
}
