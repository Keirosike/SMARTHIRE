import { redirect } from "next/navigation";
import { accountHome, getCurrentAccount } from "@/lib/auth/session";

export default async function DashboardPage() {
  const account = await getCurrentAccount();
  if (account.status === "active") redirect(accountHome(account));
  redirect(account.status === "anonymous" ? "/login" : "/login?status=" + account.status);
}
