import Link from "next/link";
import { AuthForm } from "@/components/auth/AuthForm";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { GoogleSignIn } from "@/components/auth/GoogleSignIn";
import { register } from "@/app/auth/actions";
import { redirectActiveAccount } from "@/lib/auth/session";

export default async function Page() {
  await redirectActiveAccount();
  return (
    <AuthPanel accountPage="/signup" title="Create an applicant account" description="Find and apply for jobs on SmartHire.">
      <GoogleSignIn />
      <AuthForm mode="signup" action={register} />
      <div className="auth-links"><Link href="/login">Already have an account? Sign in</Link></div>
    </AuthPanel>
  );
}
