import { UpcomingPage } from "@/components/shared/UpcomingPage";
import { requireRole } from "@/lib/auth/session";

export default async function Page() {
  await requireRole("applicant");
  return <UpcomingPage title="Applicant Dashboard" message="Application tracking will be available when applicant accounts launch." backTo="/#applicants" />;
}
