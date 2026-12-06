import type { ReactNode } from "react";
import { requireRole } from "@/lib/auth/session";
import { RecruitmentLayout } from "@/components/shared/RecruitmentLayout";
import type { WorkspaceLink } from "@/components/shared/WorkspaceNavigation";

const links: WorkspaceLink[] = [
  { href: "/employer", label: "Dashboard" },
  { href: "/employer/jobs", label: "Manage Jobs", match: "/employer/jobs/" },
  { href: "/employer/jobs/new", label: "Post a Job" },
  { href: "/employer/shortlisted", label: "Shortlisted Candidates", match: "/employer/shortlisted/" },
  { href: "/employer/hiring-records", label: "Hiring Records" },
  { href: "/employer/company", label: "Company Profile", match: "/employer/company/" },
  { href: "/employer/settings", label: "Account Settings" },
];

export default async function Layout({ children }: { children: ReactNode }) {
  await requireRole("employer");
  return <RecruitmentLayout title="Employer workspace" links={links}>{children}</RecruitmentLayout>;
}
