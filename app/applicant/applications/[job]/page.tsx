import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { advanceHiring } from "@/app/jobs/hiring-actions";
import { HiringHistory } from "@/components/jobs/HiringHistory";
import { JobAction } from "@/components/jobs/JobAction";
import { ConfirmedAction } from "@/components/shared/ConfirmedAction";
import { ApplicationStatus, controlClass, PageHeading, Panel, ResultState } from "@/components/shared/Workspace";
import { requireRole } from "@/lib/auth/session";
import { hiringHistory } from "@/lib/jobs/hiring";
import { createClient } from "@/lib/supabase/server";

export default async function Page({ params }: { params: Promise<{ job: string }> }) {
  const { job } = await params;
  if (!z.uuid().safeParse(job).success) notFound();
  const { user } = await requireRole("applicant");
  const client = await createClient();
  const { data: application, error } = await client.from("job_applications").select("job_title, company_name, status")
    .eq("job_id", job).eq("applicant_id", user.id).maybeSingle();
  if (!application && !error) notFound();
  const history = application ? await client.rpc("application_hiring_history", { target: job, candidate: user.id }) : null;
  const events = history && !history.error ? hiringHistory.safeParse(history.data).data : undefined;
  const action = (stage: string) => advanceHiring.bind(null, "applicant", job, user.id, stage, events?.[0]?.id ?? null);
  const status = application?.status;
  const hasInterview = status === "interview_invited" || status === "interview_confirmed";
  return <main className="wrap max-w-5xl space-y-4 py-7">
    <PageHeading title={application?.job_title ?? "Application details"} description={application?.company_name}
      actions={<Link className="button outline" href="/applicant/applications">Back to My Applications</Link>} />
    {application && <Panel className="grid gap-4">
      <div><ApplicationStatus status={application.status} /></div>
      {events && <HiringHistory events={events} />}
      {events && hasInterview && <div className="grid gap-4">
        {status === "interview_invited" && <ConfirmedAction action={action("interview_confirmed")} label="Accept interview"
          description="Confirm that you can attend at the scheduled time." success="Interview confirmed." />}
        <JobAction action={action("interview_reschedule")} label="Request another time" success="Reschedule requested.">
          <label className="grid gap-1">Availability (optional)
            <textarea className={controlClass} name="details" maxLength={2000} rows={2} />
          </label>
        </JobAction>
        <ConfirmedAction action={action("interview_declined")} label="Decline interview"
          description="Let the employer know you will not attend this interview." success="Interview invitation declined." />
      </div>}
      {events && status === "offer_sent" && <div className="flex flex-wrap items-start gap-3">
        <ConfirmedAction action={action("offer_accepted")} label="Accept offer"
          description="Send your acceptance to the employer in SmartHire." success="Offer accepted." />
        <ConfirmedAction action={action("offer_declined")} label="Decline offer"
          description="Decline this job offer." success="Offer declined." />
      </div>}
    </Panel>}
    {!events && <ResultState error>Application activity could not be loaded.</ResultState>}
  </main>;
}
