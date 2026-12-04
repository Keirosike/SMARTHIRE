import { redirect } from "next/navigation";
import { dashboards, getCurrentAccount } from "@/lib/auth/session";

export default async function DashboardPage() {
  const account = await getCurrentAccount();
  if (account.status === "active") redirect(dashboards[account.role]);
  redirect(account.status === "anonymous" ? "/login" : "/login?status=" + account.status);
}
