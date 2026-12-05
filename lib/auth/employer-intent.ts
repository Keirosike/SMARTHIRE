import { cookies } from "next/headers";
import { authCookie } from "./config";
import { accountHome, type Role } from "./session";

export function accountDestination(account: { role: Role; onboardingComplete: boolean }, employer: boolean) {
  return employer && account.role === "applicant" ? "/employer-registration" : accountHome(account);
}

export async function setGoogleEmployerIntent(employer: boolean) {
  const { name, options } = authCookie("google-employer");
  (await cookies()).set(name, employer ? "yes" : "", { ...options, maxAge: employer ? 600 : 0 });
}

export async function consumeGoogleEmployerIntent() {
  const { name } = authCookie("google-employer");
  const employer = (await cookies()).get(name)?.value === "yes";
  if (employer) await setGoogleEmployerIntent(false);
  return employer;
}
