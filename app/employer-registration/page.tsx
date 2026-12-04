import Link from "next/link";
import { redirect } from "next/navigation";
import { registerEmployer } from "@/app/auth/actions";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { AuthForm } from "@/components/auth/AuthForm";
import { GoogleSignIn } from "@/components/auth/GoogleSignIn";
import { SignInForm } from "@/components/auth/SignInForm";
import { EmployerRequestForm } from "@/components/employer/EmployerRequestForm";
import { getCurrentAccount } from "@/lib/auth/session";

export default async function Page({ searchParams }: { searchParams: Promise<{ mode?: string; status?: string }> }) {
  const account = await getCurrentAccount();
  if (account.status === "anonymous") {
    const { mode, status } = await searchParams;
    const signingIn = mode === "sign-in";
    const googleError = status === "google-error" || status === "google-cancelled";
    return (
      <AuthPanel signIn={signingIn ? "employer" : undefined} title={signingIn ? "Sign in for Employer access" : "Employer registration"}
        description={signingIn ? "Access your SmartHire account with email or Google." : "Verify your email and complete your company profile to start hiring."}>
        {googleError && <p role="status" className="auth-notice">Google sign-in did not complete. Try again or sign in with email.</p>}
        {signingIn ? <SignInForm employer /> : <>
          <GoogleSignIn employer />
          <AuthForm mode="signup" action={registerEmployer} buttonLabel="Create account" />
          <div className="auth-links">
            <Link href="/employer-registration?mode=sign-in">Use your existing account</Link>
          </div>
        </>}
      </AuthPanel>
    );
  }
  if (account.status !== "active") redirect(`/login?status=${account.status}`);
  if (account.role === "employer") redirect("/employer");
  if (account.role === "admin") redirect("/admin");

  return (
    <AuthPanel title="Employer access" description="Complete your company profile to start hiring.">
      <EmployerRequestForm />
      <div className="auth-links"><Link href="/applicant">Back to Applicant Dashboard</Link></div>
    </AuthPanel>
  );
}
