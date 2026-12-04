import type { ReactNode } from "react";
import { adminSections, adminWorkspace } from "@/lib/admin/workspace";
import { RecruitmentLayout } from "@/components/shared/RecruitmentLayout";
import { AdminMfa } from "@/components/employer/AdminMfa";
import { ResultState } from "@/components/shared/Workspace";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { SignOutForm } from "@/components/auth/SignOutForm";

export default async function Layout({ children }: { children: ReactNode }) {
  const { client, verified } = await adminWorkspace();
  if (!verified) {
    const factors = await client.auth.mfa.listFactors();
    return <AuthPanel title="Verify your authenticator" description="Enter the six-digit code from your authenticator app to continue."
      headerAction={<SignOutForm />}>
      {factors.error ? <ResultState error>Authenticator details could not be loaded. Refresh to try again.</ResultState> :
        <AdminMfa factors={factors.data?.totp.map((factor, index) => ({
          id: factor.id, label: factor.friendly_name || "Authenticator " + (index + 1),
        })) ?? []} />}
    </AuthPanel>;
  }

  return <RecruitmentLayout title="Admin workspace" links={[
    { href: "/admin", label: "Dashboard" },
    ...adminSections.map(([section, label]) => ({ href: "/admin/" + section, label })),
    { href: "/admin/settings", label: "Account Settings" },
  ]}>{children}</RecruitmentLayout>;
}
