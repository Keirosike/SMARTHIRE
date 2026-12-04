import { AuthPanel } from "@/components/auth/AuthPanel";

export default function Loading() {
  return (
    <AuthPanel signIn title="Sign in" description="Access your SmartHire account with email or Google.">
      <p className="auth-notice" role="status">Loading sign-in form…</p>
      <div className="mt-4 grid gap-3" aria-hidden="true">
        <div className="h-11 rounded-lg bg-hire-pale" />
        <div className="h-11 rounded-lg bg-hire-pale" />
        <div className="h-11 rounded-lg bg-hire-pale" />
      </div>
    </AuthPanel>
  );
}
