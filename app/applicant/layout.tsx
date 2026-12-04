import type { ReactNode } from "react";
import { ApplicantNavigation, ApplicantWorkspaceSidebar } from "@/components/applicant/ApplicantNavigation";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { requireRole } from "@/lib/auth/session";

export default async function Layout({ children }: { children: ReactNode }) {
  await requireRole("applicant");
  return <div className="role-workspace min-h-screen">
    <a className="skip" href="#applicant-content">Skip to content</a>
    <ApplicantNavigation signOut={<SignOutForm />} />
    <div className="wrap grid items-start gap-5 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-7 lg:py-8">
      <ApplicantWorkspaceSidebar />
      <div id="applicant-content" className="applicant-content min-w-0" tabIndex={-1}>{children}</div>
    </div>
  </div>;
}
