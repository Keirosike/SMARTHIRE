import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { PageHeading, Panel } from "@/components/shared/Workspace";

export default async function Page() {
  const { user } = await requireRole("employer");
  return <>
    <PageHeading title="Account settings" />
    <Panel className="space-y-3">
      <h2 className="text-lg font-bold">Sign-in email</h2>
      <p className="muted">{user.email}</p>
      <Link className="button outline" href="/forgot-password">Reset password</Link>
    </Panel>
  </>;
}
