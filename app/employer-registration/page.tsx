import Link from "next/link";
import { redirect } from "next/navigation";
import { loginEmployer, registerEmployer } from "@/app/auth/actions";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { AuthForm } from "@/components/auth/AuthForm";
import { GoogleSignIn } from "@/components/auth/GoogleSignIn";
import { EmployerRequestForm } from "@/components/employer/EmployerRequestForm";
import { getCurrentAccount } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export default async function Page({ searchParams }: { searchParams: Promise<{ mode?: string; status?: string }> }) {
  const account = await getCurrentAccount();
  if (account.status === "anonymous") {
    const { mode, status } = await searchParams;
    const signingIn = mode === "sign-in";
    const googleError = status === "google-error" || status === "google-cancelled";
    return (
      <AuthPanel title={signingIn ? "Sign in for Employer access" : "Employer registration"}
        description="An Admin reviews each request before you can create a company profile.">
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

  const client = await createClient();
  const { data: request, error } = await client.from("employer_requests")
    .select("status, company_name").eq("applicant_id", account.user.id)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();

  return (
    <AuthPanel title="Employer access" description="An Admin reviews each request before you can create a company profile.">
      {error ? <p className="auth-notice" role="alert">Request status could not be loaded. Refresh to try again.</p> :
        request?.status === "pending" ? (
          <p className="auth-notice break-words" role="status">Your request for {request.company_name} is pending review.</p>
        ) : (
          <>
            {request?.status === "declined" && <p className="auth-notice" role="status">Your last request was declined. You can submit a new request.</p>}
            <EmployerRequestForm />
          </>
        )}
      <div className="auth-links"><Link href="/applicant">Back to Applicant Dashboard</Link></div>
    </AuthPanel>
  );
}
