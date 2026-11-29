import { UpcomingPage } from "@/components/shared/UpcomingPage";
import { requireRole } from "@/lib/auth/session";

export default async function Page() {
  await requireRole("employer");
  return <UpcomingPage title="Employer Portal" message="Job posting and candidate review will be available when employer accounts launch." backTo="/#employers" />;
}
