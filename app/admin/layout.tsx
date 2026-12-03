import type { ReactNode } from "react";
import { adminSections, adminWorkspace } from "@/lib/admin/workspace";
import { RecruitmentLayout } from "@/components/shared/RecruitmentLayout";
import { AdminMfa } from "@/components/employer/AdminMfa";
import { PageHeading, ResultState } from "@/components/shared/Workspace";

export default async function Layout({ children }: { children: ReactNode }) {
  const { client, verified } = await adminWorkspace();
  if (!verified) {
    const factors = await client.auth.mfa.listFactors();
    return <RecruitmentLayout title="Admin workspace">
      <PageHeading title="Admin Dashboard" />
      {factors.error ? <ResultState error>Authenticator details could not be loaded. Refresh to try again.</ResultState> :
        <AdminMfa factors={factors.data?.totp.map((factor, index) => ({
          id: factor.id, label: factor.friendly_name || "Authenticator " + (index + 1),
        })) ?? []} />}
    </RecruitmentLayout>;
  }

  return <RecruitmentLayout title="Admin workspace" links={[
    { href: "/admin", label: "Dashboard" },
    ...adminSections.map(([section, label]) => ({ href: "/admin/" + section, label })),
    { href: "/admin/settings", label: "Account Settings" },
  ]}>{children}</RecruitmentLayout>;
}
