import { UpcomingPage } from "@/components/shared/UpcomingPage";
import { requireRole } from "@/lib/auth/session";

export default async function Page() {
  await requireRole("admin");
  return <UpcomingPage title="Admin Dashboard" message="Administration tools will be available in a later release." backTo="/" />;
}
