import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { VerifyEmailForm } from "@/components/auth/VerifyEmailForm";
import { getPendingSignup } from "@/lib/auth/pending-signup";
import { redirectActiveAccount } from "@/lib/auth/session";

export default async function Page() {
  await redirectActiveAccount();
  const pending = await getPendingSignup();
  if (!pending) redirect("/signup");

  return (
    <AuthPanel title="Verify your email" description="Enter the six-digit code sent to">
      <p className="auth-recipient">{pending.email}</p>
      <VerifyEmailForm resendAt={pending.resendAt} serverNow={Date.now()} />
      <aside className="auth-verification-help">
        <h2>Didn&apos;t receive the code?</h2>
        <p>Check your spam or junk folder.</p>
      </aside>
      <div className="auth-links">
        <Link href={pending.employer ? "/employer-registration" : "/signup"}>Use a different email</Link>
        <Link href={pending.employer ? "/employer-registration?mode=sign-in" : "/login"}>Back to sign in</Link>
      </div>
    </AuthPanel>
  );
}
