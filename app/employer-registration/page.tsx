import Link from "next/link";
import { redirect } from "next/navigation";
import { loginEmployer, registerEmployer } from "@/app/auth/actions";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { AuthForm } from "@/components/auth/AuthForm";
import { GoogleSignIn } from "@/components/auth/GoogleSignIn";
import { EmployerRequestForm } from "@/components/employer/EmployerRequestForm";
import { getCurrentAccount } from "@/lib/auth/session";

export default async function Page({ searchParams }: { searchParams: Promise<{ mode?: string; status?: string }> }) {
  const account = await getCurrentAccount();
  if (account.status === "anonymous") {
    const { mode, status } = await searchParams;
    const signingIn = mode === "sign-in";
    const googleError = status === "google-error" || status === "google-cancelled";
    return (
      <AuthPanel accountPage={signingIn ? undefined : "/employer-registration"} title={signingIn ? "Sign in for Employer access" : "Employer registration"}
        description="Verify your email and complete your company profile to start hiring.">
        {googleError && <p role="status" className="auth-notice">Google sign-in did not complete. Try again or sign in with email.</p>}
        <GoogleSignIn employer />
        <AuthForm mode={signingIn ? "login" : "signup"} action={signingIn ? loginEmployer : registerEmployer}
          buttonLabel={signingIn ? "Sign in" : "Create account"} />
        <div className="auth-links">
          {signingIn ? <><Link href="/employer-registration">Create an account</Link><Link href="/forgot-password">Forgot password?</Link></> :
            <Link href="/employer-registration?mode=sign-in">Use your existing account</Link>}
        </div>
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
