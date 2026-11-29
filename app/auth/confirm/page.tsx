import Link from "next/link";
import type { Metadata } from "next";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { ConfirmButton } from "@/components/auth/ConfirmButton";
import { recoveryLink } from "@/lib/auth/validation";
import { confirmEmailLink } from "../actions";

export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const result = recoveryLink.safeParse(await searchParams);
  if (!result.success) {
    return (
      <AuthPanel title="This link is invalid or expired" description="Return to sign in or request a new password reset link.">
        <div className="auth-links"><Link href="/login">Back to sign in</Link><Link href="/forgot-password">Request a reset link</Link></div>
      </AuthPanel>
    );
  }

  return (
    <AuthPanel title="Continue to password reset"
      description="Continue to verify this one-time link.">
      <form className="auth-form" action={confirmEmailLink}>
        <input name="token_hash" type="hidden" value={result.data.token_hash} />
        <input name="type" type="hidden" value={result.data.type} />
        <ConfirmButton />
      </form>
    </AuthPanel>
  );
}
