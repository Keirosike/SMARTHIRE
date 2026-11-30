import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export default async function Page() {
  const { user } = await requireRole("applicant");
  const client = await createClient();
  const { data, error } = await client.from("job_applications").select("job_id, status, job_title, company_name")
    .eq("applicant_id", user.id).order("submitted_at", { ascending: false });
  return (
    <main className="wrap max-w-3xl space-y-4 py-8">
      <h1 className="text-3xl font-bold">My applications</h1>
      <div className="flex flex-wrap gap-2">
        <Link className="button outline" href="/applicant">Applicant Dashboard</Link>
        <Link className="button primary" href="/jobs">Browse jobs</Link>
      </div>
      {error ? <p role="alert">Applications could not be loaded.</p> : !data?.length ? <p>You have no applications yet.</p> :
        <ul className="grid gap-3">{data.map((item) => <li key={item.job_id} className="card break-words">
          <h2 className="font-bold">{item.job_title}</h2>
          <p>{item.company_name}</p>
          <p className="capitalize">Status: {item.status}</p>
        </li>)}</ul>}
    </main>
  );
}
