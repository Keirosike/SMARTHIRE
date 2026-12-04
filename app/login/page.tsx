import { AuthPanel } from "@/components/auth/AuthPanel";
import { SignInForm } from "@/components/auth/SignInForm";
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
      <SignInForm />
    </AuthPanel>
  );
}
