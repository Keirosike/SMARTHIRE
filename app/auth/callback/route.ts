import { NextResponse } from "next/server";
import { authUrl } from "@/lib/auth/config";
import { clearPendingSignup } from "@/lib/auth/pending-signup";
import { clearRecovery } from "@/lib/auth/recovery";
import { getAccount } from "@/lib/auth/session";
import { accountDestination, consumeGoogleEmployerIntent } from "@/lib/auth/employer-intent";
import { createClient } from "@/lib/supabase/server";

function goTo(path: string) {
  const response = NextResponse.redirect(authUrl(path), 303);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function GET(request: Request) {
  const employer = await consumeGoogleEmployerIntent();
  const params = new URL(request.url).searchParams;
  const loginPath = employer ? "/employer-registration" : "/login";
  if (params.get("error") === "access_denied") return goTo(`${loginPath}?status=google-cancelled`);

  const code = params.get("code");
  if (params.has("error") || params.has("error_code") || !code || code.length > 512) {
    return goTo(`${loginPath}?status=google-error`);
  }

  const client = await createClient();
  const { data, error } = await client.auth.exchangeCodeForSession(code);
  if (error || !data.session) return goTo(`${loginPath}?status=google-error`);

  await clearRecovery();
  const account = await getAccount(client);
  if (account.status !== "active") {
    await client.auth.signOut({ scope: "local" });
    return goTo(`/login?status=${account.status}`);
  }
  await clearPendingSignup();
  return goTo(accountDestination(account.role, employer));
}
