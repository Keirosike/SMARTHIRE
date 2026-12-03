import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function Page() {
  const client = await createClient();
  const { data, error } = await client.from("jobs").select("id, title, company_name, location")
    .is("closed_at", null).not("published_at", "is", null).order("published_at", { ascending: false }).limit(50);
  return (
    <main className="wrap min-h-screen space-y-5 py-8">
      <h1 className="text-3xl font-bold">Jobs</h1>
      {error ? <p role="alert">Listings could not be loaded.</p> : !data?.length ? <p>No open jobs yet.</p> : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {data.map((job) => <li key={job.id} className="card min-w-0 break-words">
            <h2 className="text-xl font-bold">{job.title}</h2>
            <p className="muted">{job.company_name} · {job.location}</p>
            <Link className="button outline mt-3" href={"/jobs/" + job.id}>View job</Link>
          </li>)}
        </ul>
      )}
    </main>
  );
}
