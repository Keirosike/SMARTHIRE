import { cookies } from "next/headers";
import { z } from "zod";
import { authCookie } from "./config";
import { email } from "./validation";

const resendInterval = 60_000;
const pendingSignup = z.object({ email, resendAt: z.number().int().nonnegative(), employer: z.boolean().optional() });

export async function getPendingSignup() {
  const value = (await cookies()).get(authCookie("signup").name)?.value;
  if (!value) return null;
  try {
    const parsed = pendingSignup.safeParse(JSON.parse(value));
    if (parsed.success && parsed.data.resendAt <= Date.now() + resendInterval) return parsed.data;
  } catch {
    // Invalid cookies cannot start or authorize a signup.
  }
  return null;
}

export async function setPendingSignup(address: string, employer = false) {
  const resendAt = Date.now() + resendInterval;
  const { name, options } = authCookie("signup");
  (await cookies()).set(name, JSON.stringify({ email: address, resendAt, employer }), { ...options, maxAge: 3600 });
  return resendAt;
}

export async function clearPendingSignup() {
  const { name, options } = authCookie("signup");
  (await cookies()).set(name, "", { ...options, maxAge: 0 });
}
