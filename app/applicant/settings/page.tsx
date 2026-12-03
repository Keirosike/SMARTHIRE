import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { PageHeading, Panel } from "@/components/shared/Workspace";

export default async function Page() {
  const { user } = await requireRole("applicant");
  return <main className="wrap max-w-4xl py-7">
    <PageHeading title="Account settings" description="Manage your SmartHire sign-in and account access." />
    <Panel className="space-y-3">
      <h2 className="text-lg font-bold">Sign-in email</h2>
      <p className="muted">{user.email}</p>
      <div className="flex flex-wrap gap-2">
        <Link className="button outline" href="/forgot-password">Reset password</Link>
        <Link className="button outline" href="/employer-registration">Employer access</Link>
      </div>
    </Panel>
  </main>;
}
