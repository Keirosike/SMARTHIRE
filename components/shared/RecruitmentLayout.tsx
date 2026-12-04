import type { ReactNode } from "react";
import { Logo } from "./Logo";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { WorkspaceNavigation, type WorkspaceLink } from "./WorkspaceNavigation";
import { UserRound } from "lucide-react";

export function RecruitmentLayout({ title, links, children }: { title: string; links?: WorkspaceLink[]; children: ReactNode }) {
  return <div className="role-workspace min-h-screen">
    <a href="#workspace-content" className="skip">Skip to workspace content</a>
    <header className="site-header portal-site-header">
      <div className="wrap flex min-h-16 flex-wrap items-center justify-between gap-2 py-1">
        <Logo />
        {links && <WorkspaceNavigation title={title} links={links.slice(0, 3)} horizontal />}
        <details className="relative">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-1 text-sm font-semibold">
            <span className="grid size-8 place-items-center rounded-full bg-hire-pale text-hire-dark"><UserRound size={16} aria-hidden="true" /></span>
            Account
          </summary>
          <div className="absolute right-0 top-full z-20 mt-2 grid w-44 gap-2 rounded-lg border border-hire-line bg-white p-2">
            {links?.filter(({ href }) => href.endsWith("/settings")).map(({ href }) =>
              <a key={href} href={href} className="flex min-h-11 items-center rounded-md px-2 hover:bg-hire-pale">Account Settings</a>)}
            <SignOutForm />
          </div>
        </details>
      </div>
    </header>
    <div className={"wrap grid items-start gap-5 py-5 lg:gap-7 lg:py-8 " + (links ? "lg:grid-cols-[12rem_minmax(0,1fr)]" : "")}>
      {links && <aside className="navigation-card lg:sticky lg:top-24">
        <WorkspaceNavigation title={title} links={links} />
      </aside>}
      <main id="workspace-content" tabIndex={-1} className="min-w-0 space-y-4">{children}</main>
    </div>
  </div>;
}
