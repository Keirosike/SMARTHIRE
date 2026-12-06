import { advanceHiring } from "@/app/jobs/hiring-actions";
import { JobAction } from "@/components/jobs/JobAction";
import { HiringHistory } from "@/components/jobs/HiringHistory";
import { ConfirmedAction } from "@/components/shared/ConfirmedAction";
import { controlClass } from "@/components/shared/Workspace";
import type { HiringEvent } from "@/lib/jobs/hiring";

export function HiringActions({ job, applicant, status, events }: {
  job: string; applicant: string; status: string; events: HiringEvent[];
}) {
  const latestEvent = events[0]?.id ?? null;
  const action = (stage: string) => advanceHiring.bind(null, "employer", job, applicant, stage, latestEvent);
  const canInvite = ["shortlisted", "interview_invited", "interview_confirmed", "interview_reschedule", "interview_declined", "interview_completed"].includes(status);
  const canDecline = !["submitted", "shortlisted", "declined", "offer_declined", "hired"].includes(status);
  const interviewAt = events.find((event) => event.interview_at)?.interview_at;
  const canComplete = status === "interview_confirmed" && !!interviewAt && Date.parse(interviewAt) <= Date.now();
  return <section className="grid min-w-0 gap-4" aria-labelledby="hiring-heading">
    <h3 className="font-semibold" id="hiring-heading">Interview and hiring</h3>
    <HiringHistory events={events} />
    {canInvite && <JobAction key={status + latestEvent} action={action("interview_invited")}
      label={status === "shortlisted" ? "Invite to interview" : status === "interview_completed" ? "Invite to another round" : "Send updated invitation"}
      success="Interview invitation sent in My Applications.">
      <label className="grid min-w-0 gap-1">Interview date and time (Philippine time)
        <input className={controlClass} name="interview" type="datetime-local" required />
      </label>
      <label className="grid gap-1">Meeting link or office address and instructions
        <textarea className={controlClass} name="details" required maxLength={2000} rows={2} />
      </label>
    </JobAction>}
    {canComplete && <JobAction action={action("interview_completed")} label="Mark interview complete" success="Interview marked complete.">
      <label className="grid gap-1">Private interview notes (optional)
        <textarea className={controlClass} name="notes" maxLength={2000} rows={2} />
      </label>
    </JobAction>}
    {status === "interview_completed" && <JobAction action={action("offer_sent")} label="Send offer" success="Offer sent in My Applications.">
      <label className="grid gap-1">Offer details
        <textarea className={controlClass} name="details" required maxLength={2000} rows={3} />
      </label>
    </JobAction>}
    {status === "offer_accepted" && <ConfirmedAction action={action("hired")} label="Confirm hire"
      description="Record this candidate as hired." success="Hire recorded." />}
    {canDecline && <ConfirmedAction action={action("declined")} label="Decline"
      description="Close this application and show Declined in My Applications." success="Application declined." />}
  </section>;
}
