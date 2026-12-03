import { ApplicantNavigation } from "@/components/applicant/ApplicantNavigation";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { Navbar } from "@/components/shared/Navbar";
import { getCurrentAccount, dashboards } from "@/lib/auth/session";

export async function PublicJobNavigation() {
  const account = await getCurrentAccount();
  if (account.status === "active" && account.role === "applicant") {
    return <ApplicantNavigation signOut={<SignOutForm />} />;
  }
  return <Navbar dashboard={account.status === "active" ? dashboards[account.role] : undefined} />;
}
