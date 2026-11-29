import Link from "next/link";
import { AuthForm } from "@/components/auth/AuthForm";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { requestPasswordReset } from "@/app/auth/actions";

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  return (
    <AuthPanel title="Reset your password" description="Enter your email address to request a reset link.">
      {status === "unavailable" && <p className="auth-error" role="alert">Password recovery is temporarily unavailable. Please try again later.</p>}
      <AuthForm mode="forgot" action={requestPasswordReset} />
      <div className="auth-links"><Link href="/login">Back to sign in</Link></div>
    </AuthPanel>
  );
}
