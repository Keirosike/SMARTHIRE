import { AuthPanel } from "@/components/auth/AuthPanel";

export default function Loading() {
  return (
    <AuthPanel title="Sign in" description="Access your SmartHire account.">
      <p className="auth-notice" role="status">Loading sign-in form…</p>
    </AuthPanel>
  );
}
