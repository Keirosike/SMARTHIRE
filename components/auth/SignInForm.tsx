import Link from "next/link";
import { login, loginEmployer } from "@/app/auth/actions";
import { AuthForm } from "./AuthForm";
import { GoogleSignIn } from "./GoogleSignIn";

export function SignInForm({ employer = false }: { employer?: boolean }) {
  return <>
    <AuthForm mode="login" action={employer ? loginEmployer : login} />
    <div className="mt-2 flex justify-end">
      <Link className="inline-flex min-h-11 items-center font-semibold text-hire-dark underline underline-offset-4"
        href="/forgot-password">Forgot password?</Link>
    </div>
    <p className="auth-divider"><span>or</span></p>
    <GoogleSignIn employer={employer} showDivider={false} />
    <nav className="auth-links border-t border-hire-line pt-2" aria-label="Create a SmartHire account">
      <Link href="/signup">Create an applicant account</Link>
      <Link href="/employer-registration">Register as an employer</Link>
    </nav>
  </>;
}
