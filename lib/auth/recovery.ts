import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { createClient } from "@/lib/supabase/server";
import { authCookie } from "./config";

const lifetimeSeconds = 10 * 60;

type Client = Awaited<ReturnType<typeof createClient>>;

function signature(sessionId: string, expiresAt: string) {
  const secret = process.env.AUTH_RECOVERY_SECRET;
  if (!secret || secret.length < 32) return null;
  return createHmac("sha256", secret).update(`${sessionId}:${expiresAt}`).digest("base64url");
}

export async function startRecovery(client: Client) {
  const { data } = await client.auth.getClaims();
  const sessionId = data?.claims.session_id;
  if (typeof sessionId !== "string") return false;
  const expiresAt = String(Math.floor(Date.now() / 1000) + lifetimeSeconds);
  const proof = signature(sessionId, expiresAt);
  if (!proof) return false;

  const { name, options } = authCookie("recovery");
  (await cookies()).set(name, `${expiresAt}.${proof}`, { ...options, maxAge: lifetimeSeconds });
  return true;
}

export async function hasRecovery(client: Client) {
  const value = (await cookies()).get(authCookie("recovery").name)?.value;
  const parsed = /^(\d{10})\.([a-zA-Z0-9_-]{43})$/.exec(value ?? "");
  if (!parsed || Number(parsed[1]) <= Math.floor(Date.now() / 1000)) return false;

  const { data } = await client.auth.getClaims();
  const sessionId = data?.claims.session_id;
  if (typeof sessionId !== "string") return false;
  const proof = signature(sessionId, parsed[1]);
  return proof !== null && timingSafeEqual(Buffer.from(parsed[2]), Buffer.from(proof));
}

export async function clearRecovery() {
  const { name, options } = authCookie("recovery");
  (await cookies()).set(name, "", { ...options, maxAge: 0 });
}
