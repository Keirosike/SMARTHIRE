import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { hasAdminMfa } from "@/lib/employer/server";
import { AdminMfa } from "@/components/employer/AdminMfa";
import { JobAction } from "@/components/jobs/JobAction";
import { setAccountStatus } from "./actions";

type Overview = {
  accounts: { id: string; display_name: string | null; role: string; account_status: string }[];
  companies: { id: string; name: string; complete: boolean }[];
  jobs: { id: string; title: string; company_name: string; status: string }[];
};

export default async function Page() {
  await requireRole("admin");
  const client = await createClient();
  const verified = await hasAdminMfa(client);
  const factors = !verified ? await client.auth.mfa.listFactors() : null;
  const overview = verified ? await client.rpc("admin_recruitment_overview") : null;
  const data = overview?.data as Overview | null | undefined;

  return (
    <main className="section-tint min-h-screen py-8">
      <div className="wrap max-w-5xl space-y-5">
        <header className="rounded-2xl border border-blue-100 bg-blue-50 p-5 sm:p-8">
          <h1 className="text-2xl font-bold sm:text-3xl">Admin Dashboard</h1>
          <p className="muted">Manage accounts and monitor company profiles and jobs.</p>
        </header>
        {!verified && (
          factors?.error ? <p className="card" role="alert">Authenticator details could not be loaded. Refresh to try again.</p> :
            <AdminMfa factors={factors?.data?.totp.map((factor, index) => ({
              id: factor.id, label: factor.friendly_name || `Authenticator ${index + 1}`,
            })) ?? []} />
        )}
        {overview?.error && <p className="card" role="alert">Monitoring data could not be loaded. Refresh to try again.</p>}
        {data && <>
          <section className="card space-y-4" aria-labelledby="accounts">
            <h2 id="accounts" className="text-xl font-bold">Recent accounts</h2>
            {!data.accounts.length && <p>No Applicant or Employer accounts yet.</p>}
            <ul className="divide-y divide-slate-200">
              {data.accounts.map((account) => <li key={account.id} className="grid min-w-0 grid-cols-1 gap-3 py-4 sm:grid-cols-2">
                <div className="[overflow-wrap:anywhere]">
                  <h3 className="font-semibold">{account.display_name || "Unnamed account"}</h3>
                  <p className="capitalize">{account.role} · {account.account_status}</p>
                  <p className="muted text-xs">{account.id}</p>
                </div>
                <JobAction key={account.account_status} action={setAccountStatus.bind(null, account.id,
                  account.account_status === "active" ? "suspended" : "active")}
                  label={account.account_status === "active" ? "Suspend account" : "Restore account"} success="Account status updated.">
                  {account.account_status === "active" && <label className="flex min-h-11 items-start gap-2 text-sm">
                    <input type="checkbox" name="confirm" required className="mt-1 shrink-0" />
                    <span>Confirm suspension of this account.</span>
                  </label>}
                </JobAction>
              </li>)}
            </ul>
          </section>
          <div className="grid min-w-0 gap-5 sm:grid-cols-2">
            <section className="card space-y-3" aria-labelledby="companies">
              <h2 id="companies" className="text-xl font-bold">Recent companies</h2>
              {!data.companies.length && <p>No company profiles yet.</p>}
              <ul className="space-y-3">
                {data.companies.map((company) => <li key={company.id} className="[overflow-wrap:anywhere]">
                  <h3 className="font-semibold">{company.name}</h3>
                  <p className="muted text-sm">{company.complete ? "Profile complete" : "Profile incomplete"}</p>
                </li>)}
              </ul>
            </section>
            <section className="card space-y-3" aria-labelledby="jobs">
              <h2 id="jobs" className="text-xl font-bold">Recent jobs</h2>
              {!data.jobs.length && <p>No jobs yet.</p>}
              <ul className="space-y-3">
                {data.jobs.map((job) => <li key={job.id} className="[overflow-wrap:anywhere]">
                  <h3 className="font-semibold">{job.title}</h3>
                  <p className="muted text-sm">{job.company_name} · <span className="capitalize">{job.status}</span></p>
                </li>)}
              </ul>
            </section>
          </div>
        </>}
      </div>
    </main>
  );
}
