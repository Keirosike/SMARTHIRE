import Link from "next/link";
import { adminWorkspace } from "@/lib/admin/workspace";
import { PageHeading, Panel } from "@/components/shared/Workspace";

export default async function Page() {
  const { account, verified } = await adminWorkspace();
  if (!verified) return null;
  return <>
    <PageHeading title="Account settings" />
    <Panel className="space-y-3">
      <h2 className="text-lg font-bold">Your Admin account</h2>
      <p>{account.user.email}</p>
      <p className="muted">This session has passed authenticator verification.</p>
      <Link className="button outline" href="/forgot-password">Reset password</Link>
    </Panel>
  </>;
}
