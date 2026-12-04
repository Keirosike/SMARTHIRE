import Link from "next/link";
import { AuthForm } from "@/components/auth/AuthForm";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { GoogleSignIn } from "@/components/auth/GoogleSignIn";
import { login } from "@/app/auth/actions";
import { redirectActiveAccount } from "@/lib/auth/session";

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await redirectActiveAccount();
  const { status } = await searchParams;
  const notices = new Map([
    ["password-updated", "Your password was updated. Sign in with your new password."],
    ["suspended", "This account is suspended."],
    ["unverified", "Confirm your email before signing in."],
    ["unavailable", "Your account could not be verified. Please try again later."],
    ["google-cancelled", "Google sign-in was cancelled. You can try again or sign in with email."],
    ["google-error", "Google sign-in could not be completed. Try again or sign in with email."],
  ]);
  const notice = status ? notices.get(status) : null;
  return (
    <AuthPanel signIn="applicant" title="Sign in" description="Access your SmartHire account with email or Google.">
      {notice && <p className="auth-notice" role="status">{notice}</p>}
      <AuthForm mode="login" action={login} />
      <div className="mt-2 flex justify-end">
        <Link className="inline-flex min-h-11 items-center font-semibold text-hire-dark underline underline-offset-4" href="/forgot-password">Forgot password?</Link>
      </div>
      <p className="auth-divider"><span>or</span></p>
      <GoogleSignIn showDivider={false} />
      <nav className="auth-links border-t border-hire-line pt-2" aria-label="Create a SmartHire account">
        <Link href="/signup">Create an applicant account</Link>
        <Link href="/employer-registration">Register as an employer</Link>
      </nav>
    </AuthPanel>
  );
}
