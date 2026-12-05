import Link from "next/link";
import { AuthForm } from "@/components/auth/AuthForm";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { resetPassword } from "@/app/auth/actions";
import { hasRecovery } from "@/lib/auth/recovery";
import { getAccount } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export default async function Page() {
  const client = await createClient();
  const account = await hasRecovery(client) ? await getAccount(client) : null;
  const canReset = account?.status === "active";
  const requireAuthenticator = canReset && !!account.user.factors?.some(
    ({ factor_type, status }) => factor_type === "totp" && status === "verified",
  ) && (await client.auth.getClaims()).data?.claims.aal !== "aal2";
  return (
    <AuthPanel title="Choose a new password" description={canReset
      ? "Enter and confirm your new SmartHire password."
      : "This reset session is invalid or has expired."}>
      {canReset && <AuthForm mode="reset" action={resetPassword} requireAuthenticator={requireAuthenticator} />}
      <div className="auth-links">
        {!canReset && <Link href="/forgot-password">Request a new reset link</Link>}
        <Link href="/login">Back to sign in</Link>
      </div>
    </AuthPanel>
  );
}
