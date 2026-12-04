import type { ReactNode } from "react";
import { ApplicantNavigation } from "@/components/applicant/ApplicantNavigation";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { requireRole } from "@/lib/auth/session";

export default async function Layout({ children }: { children: ReactNode }) {
  await requireRole("applicant");
  return <div className="role-workspace min-h-screen">
    <a className="skip" href="#applicant-content">Skip to content</a>
    <ApplicantNavigation signOut={<SignOutForm />} />
    <div id="applicant-content" tabIndex={-1}>{children}</div>
  </div>;
}
