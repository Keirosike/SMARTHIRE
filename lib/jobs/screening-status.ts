export function screeningInProgress(status: string | null, timestamp: string) {
  return (status === "pending" || status === "processing") && Date.now() - Date.parse(timestamp) <= 120_000;
}

export function screeningLabel(status: string | null, timestamp?: string) {
  if ((status === "pending" || status === "processing") && timestamp && !screeningInProgress(status, timestamp)) {
    return "Awaiting manual review";
  }
  switch (status) {
    case "pending": return "Pending screening";
    case "processing": return "Being screened";
    case "completed": return "Screening completed";
    case "failed": return "Screening unavailable · manual review";
    case "not_authorized": return "AI screening not authorized · manual review";
    default: return null;
  }
}
