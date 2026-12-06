"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAccount, getAuthenticatedAccount } from "@/lib/auth/session";
import { authUrl } from "@/lib/auth/config";
import { accountDestination, setGoogleEmployerIntent } from "@/lib/auth/employer-intent";
import { clearRecovery, hasRecovery, startRecovery } from "@/lib/auth/recovery";
import { clearPendingSignup, getPendingSignup, setPendingSignup } from "@/lib/auth/pending-signup";
import {
  credentials, displayName, email, recoveryLink, recoveryPassword, registration, signupCode, type AuthFormState,
} from "@/lib/auth/validation";

type Client = Awaited<ReturnType<typeof createClient>>;
type ActiveAccount = Extract<Awaited<ReturnType<typeof getAccount>>, { status: "active" }>;

async function saveApplicantName(client: Client, account: ActiveAccount) {
  if (account.role !== "applicant") return;
  const name = displayName.safeParse(account.user.user_metadata.display_name);
  if (name.success) {
    await client.from("profiles").update({ display_name: name.data })
      .eq("id", account.user.id).is("display_name", null);
  }
}

async function registerAccount(employer: boolean, formData: FormData): Promise<AuthFormState> {
  const result = registration.safeParse(Object.fromEntries(formData));
  if (!result.success) return { fields: z.flattenError(result.error).fieldErrors };

  const client = await createClient();
  const { data, error } = await client.auth.signUp({
    email: result.data.email,
    password: result.data.password,
    options: {
      data: { display_name: result.data.displayName },
    },
  });
  if (error?.code === "weak_password") return { fields: { password: ["Choose a stronger password."] } };
  if (error?.code === "user_already_exists" || error?.code === "email_exists" || (!error && data.user?.identities?.length === 0)) {
    return { fields: { email: ["This email is already registered. Sign in or reset your password."] } };
  }
  if (error?.status === 429) return { error: "Too many sign-up attempts. Wait before trying again." };
  if (error || !data.user) {
    return { error: "Registration is temporarily unavailable. Please try again later." };
  }
  if (data.session) {
    await client.auth.signOut({ scope: "local" });
    return { error: "Email verification is temporarily unavailable. Please try again later." };
  }
  await setPendingSignup(result.data.email, employer);
  redirect("/verify-email");
}

export async function register(_: AuthFormState, formData: FormData) {
  return registerAccount(false, formData);
}

export async function registerEmployer(_: AuthFormState, formData: FormData) {
  return registerAccount(true, formData);
}

export async function verifySignupCode(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const pending = await getPendingSignup();
  if (!pending) redirect("/signup");
  const result = signupCode.safeParse(formData.get("code"));
  if (!result.success) return { error: "Enter the six-digit code." };

  const client = await createClient();
  const { data, error } = await client.auth.verifyOtp({
    type: "signup", email: pending.email, token: result.data,
  });
  if (error?.status === 429) return { error: "Too many attempts. Wait a moment and try again." };
  if (error || !data.session) return { error: "That code is invalid or expired. Check the latest email or request a new code." };

  await clearPendingSignup();
  await clearRecovery();
  const account = await getAccount(client);
  if (account.status !== "active") {
    await client.auth.signOut({ scope: "local" });
    redirect(`/login?status=${account.status}`);
  }
  await saveApplicantName(client, account);
  if (pending.employer && account.role === "applicant") {
    const enrollment = await client.rpc("enroll_employer");
    if (!enrollment.error) redirect("/employer");
  }
  redirect(accountDestination(account, pending.employer === true));
}

export async function resendSignupCode(): Promise<AuthFormState & { resendAt?: number }> {
  const pending = await getPendingSignup();
  if (!pending) redirect("/signup");
  if (pending.resendAt > Date.now()) {
    return { error: "Wait before requesting another code.", resendAt: pending.resendAt };
  }

  const client = await createClient();
  const { error } = await client.auth.resend({ type: "signup", email: pending.email });
  const resendAt = await setPendingSignup(pending.email, pending.employer);
  if (error?.status === 0 || (error?.status ?? 0) >= 500) {
    return { error: "Email is temporarily unavailable. Please try again later.", resendAt };
  }
  return { message: "If your signup is pending, a new code will arrive shortly.", resendAt };
}

async function startGoogleFor(employer: boolean): Promise<AuthFormState> {
  const client = await createClient();
  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: authUrl("/auth/callback").href, skipBrowserRedirect: true },
  });
  if (error || !data.url) return { error: "Google sign-in is temporarily unavailable. Please try again." };
  await setGoogleEmployerIntent(employer);
  redirect(data.url);
}

export async function startGoogle() {
  return startGoogleFor(false);
}

export async function startEmployerGoogle() {
  return startGoogleFor(true);
}

async function signIn(employer: boolean, formData: FormData): Promise<AuthFormState> {
  const result = credentials.safeParse(Object.fromEntries(formData));
  if (!result.success) return { fields: z.flattenError(result.error).fieldErrors };

  const client = await createClient();
  const { data, error } = await client.auth.signInWithPassword(result.data);
  if (error?.code === "email_not_confirmed") return { error: "Confirm your email before signing in." };
  if (error?.status === 429) return { error: "Too many sign-in attempts. Try again later." };
  if (error || !data.user || !data.session) return { error: "Sign-in failed. Check your email and password and try again." };

  await clearRecovery();
  const account = await getAuthenticatedAccount(client, data.user);
  if (account.status !== "active") {
    await client.auth.signOut({ scope: "local" });
    if (account.status === "suspended") return { error: "This account is suspended." };
    if (account.status === "unverified") return { error: "Confirm your email before signing in." };
    return { error: "Your account could not be verified. Please try again later." };
  }

  await saveApplicantName(client, account);
  redirect(accountDestination(account, employer));
}

export async function login(_: AuthFormState, formData: FormData) {
  return signIn(false, formData);
}

export async function loginEmployer(_: AuthFormState, formData: FormData) {
  return signIn(true, formData);
}

export async function requestPasswordReset(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const result = email.safeParse(formData.get("email"));
  if (!result.success) return { fields: { email: ["Enter a valid email address."] } };
  if ((process.env.AUTH_RECOVERY_SECRET?.length ?? 0) < 32) {
    return { error: "Password recovery is temporarily unavailable. Please try again later." };
  }

  const client = await createClient();
  await client.auth.resetPasswordForEmail(result.data, { redirectTo: authUrl("/auth/confirm").href });
  return { message: "If an account exists for that email, you’ll receive a password reset link." };
}

export async function confirmEmailLink(formData: FormData) {
  const result = recoveryLink.safeParse(Object.fromEntries(formData));
  if (!result.success) redirect("/auth/confirm?status=invalid");

  const client = await createClient();
  const { error } = await client.auth.verifyOtp(result.data);
  if (error) redirect("/auth/confirm?status=invalid");

  await clearRecovery();
  const account = await getAccount(client);
  if (account.status !== "active") {
    await client.auth.signOut({ scope: "local" });
    redirect(`/login?status=${account.status}`);
  }

  if (await startRecovery(client)) redirect("/reset-password");
  await client.auth.signOut({ scope: "local" });
  redirect("/forgot-password?status=unavailable");
}

export async function resetPassword(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const result = recoveryPassword.safeParse(Object.fromEntries(formData));
  if (!result.success) return { fields: z.flattenError(result.error).fieldErrors };

  const client = await createClient();
  if (!await hasRecovery(client)) redirect("/reset-password?status=expired");
  const account = await getAccount(client);
  if (account.status !== "active") redirect(`/login?status=${account.status}`);

  const factor = account.user.factors?.find(({ factor_type, status }) => factor_type === "totp" && status === "verified");
  const code = formData.get("authenticatorCode");
  if (factor && (await client.auth.getClaims()).data?.claims.aal !== "aal2") {
    const parsed = signupCode.safeParse(code);
    if (!parsed.success) return { fields: { authenticatorCode: ["Enter your six-digit authenticator code."] } };
    const { error } = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: parsed.data });
    if (error) return { fields: { authenticatorCode: ["The code could not be verified. Try a fresh code from your authenticator."] } };
    if (!await hasRecovery(client)) redirect("/reset-password?status=expired");
  }

  const { error } = await client.auth.updateUser({ password: result.data.password });
  if (error?.code === "same_password" || error?.code === "weak_password") {
    return { fields: { password: ["Choose a new, stronger password."] } };
  }
  if (error?.code === "insufficient_aal") {
    return { error: "Authenticator verification is required to reset this password." };
  }
  if (error) return { error: "The password could not be updated. Try again or request a new reset link." };

  await clearRecovery();
  const { error: logoutError } = await client.auth.signOut({ scope: "global" });
  if (logoutError) return { message: "Your password was updated. The session could not be signed out. Sign out from your dashboard." };
  redirect("/login?status=password-updated");
}

export async function logout(): Promise<AuthFormState> {
  const client = await createClient();
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) return { error: "Could not sign out. Please try again." };
  await clearRecovery();
  redirect("/login");
}
