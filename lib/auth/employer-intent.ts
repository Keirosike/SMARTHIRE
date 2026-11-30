import { cookies } from "next/headers";
import { authCookie } from "./config";
import { dashboards, type Role } from "./session";

export function accountDestination(role: Role, employer: boolean) {
  return employer && role === "applicant" ? "/employer-registration" : dashboards[role];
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
