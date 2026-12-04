import Link from "next/link";
import { login, loginEmployer } from "@/app/auth/actions";
import { AuthForm } from "./AuthForm";
import { GoogleSignIn } from "./GoogleSignIn";

export function SignInForm({ employer = false }: { employer?: boolean }) {
  return <>
    <GoogleSignIn employer={employer} />
    <AuthForm mode="login" action={employer ? loginEmployer : login} />
    <div className="auth-links">
      <Link href={employer ? "/employer-registration" : "/signup"}>Create an account</Link>
      <Link href="/forgot-password">Forgot password?</Link>
    </div>
  </>;
}
