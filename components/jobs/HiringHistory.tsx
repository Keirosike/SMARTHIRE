import { ApplicationStatus } from "@/components/shared/Workspace";
import { hiringDateTime, type HiringEvent } from "@/lib/jobs/hiring";

export function HiringHistory({ events }: { events: HiringEvent[] }) {
  if (!events.length) return null;
  return <ol className="grid gap-3" aria-label="Hiring activity">
    {events.map((event) => <li key={event.id} className="grid gap-1 break-words border-t border-hire-line pt-3">
      <div><ApplicationStatus status={event.stage} /></div>
      {event.interview_at && <p><strong>Interview</strong> <time dateTime={event.interview_at}>
        {hiringDateTime.format(new Date(event.interview_at))} Philippine time
      </time></p>}
      {event.details && <p className="whitespace-pre-wrap">{event.details}</p>}
      {event.private_notes && <p className="whitespace-pre-wrap"><strong>Private interview notes</strong> {event.private_notes}</p>}
    </li>)}
  </ol>;
}
