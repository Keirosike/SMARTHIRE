import Link from "next/link";

export function UpcomingPage({ title, message, backTo = "/" }: { title: string; message: string; backTo?: string }) {
  return <main className="route-placeholder">
    <p className="eyebrow">Coming soon</p>
    <h1>{title}</h1>
    <p className="muted">{message}</p>
    <Link className="button primary" href={backTo}>Return to SmartHire</Link>
  </main>;
}