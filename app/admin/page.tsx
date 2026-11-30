import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { hasAdminMfa } from "@/lib/employer/server";
import { AdminMfa } from "@/components/employer/AdminMfa";
import { ReviewRequestForm } from "@/components/employer/ReviewRequestForm";
import { EvidenceLinks } from "@/components/employer/VerificationForm";
import { ReviewVerificationForm } from "@/components/employer/ReviewVerificationForm";
import { verificationColumns, type Verification } from "@/lib/employer/company";

export default async function Page() {
  await requireRole("admin");
  const client = await createClient();
  const verified = await hasAdminMfa(client);
  const factors = !verified ? await client.auth.mfa.listFactors() : null;
  const pending = verified ? await client.from("employer_requests")
    .select("id, applicant_id, company_name, profiles!employer_requests_applicant_id_fkey(display_name)")
    .eq("status", "pending").order("created_at").limit(50)
    .returns<{ id: string; applicant_id: string; company_name: string; profiles: { display_name: string | null } | null }[]>() : null;
  const verifications = verified ? await client.from("company_verifications").select(verificationColumns)
    .eq("status", "pending").order("submitted_at").limit(50).returns<Verification[]>() : null;

  return (
    <main className="section-tint min-h-screen py-8">
      <div className="wrap max-w-5xl space-y-5">
        <header className="rounded-2xl border border-blue-100 bg-blue-50 p-5 sm:p-8">
          <h1 className="text-2xl font-bold sm:text-3xl">Admin Dashboard</h1>
          <p className="muted">Review Employer access requests.</p>
        </header>
        {!verified ? (
          factors?.error ? <p className="card" role="alert">Authenticator details could not be loaded. Refresh to try again.</p> :
            <AdminMfa factors={factors?.data?.totp.map((factor, index) => ({
              id: factor.id, label: factor.friendly_name || `Authenticator ${index + 1}`,
            })) ?? []} />
        ) : (
          <section className="card space-y-4" aria-labelledby="pending-requests">
            <div>
              <h2 id="pending-requests" className="text-xl font-bold">Pending requests</h2>
              <p className="text-sm">Verify each requester’s company affiliation before approving access.</p>
            </div>
            {pending?.error ? <p role="alert">Requests could not be loaded. Refresh to try again.</p> :
              !pending?.data?.length ? <p>No pending requests.</p> : (
                <ul className="divide-y divide-slate-200">
                  {pending.data.map((request) => (
                    <li key={request.id} className="grid min-w-0 gap-3 py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                      <div className="min-w-0 break-words">
                        <h3 className="font-semibold">{request.company_name}</h3>
                        {request.profiles?.display_name && <div className="text-sm">{request.profiles.display_name}</div>}
                        <div className="muted break-all text-xs">Account {request.applicant_id}</div>
                      </div>
                      <ReviewRequestForm requestId={request.id} />
                    </li>
                  ))}
                </ul>
              )}
          </section>
        )}
        {verified && <section className="card space-y-4" aria-labelledby="company-verification-queue">
          <h2 id="company-verification-queue" className="text-xl font-bold">Pending company verifications</h2>
          {verifications?.error ? <p role="alert">Company verifications could not be loaded. Refresh to try again.</p> :
            !verifications?.data?.length ? <p>No company verifications pending.</p> : (
              <ul className="divide-y divide-slate-200">
                {verifications.data.map((submission) => <li key={submission.id} className="grid min-w-0 grid-cols-1 gap-3 py-4">
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <h3 className="font-semibold">{submission.company_name}</h3>
                    <p className="text-sm">{submission.company_type} · {submission.registration_type} {submission.registration_number}</p>
                  </div>
                  <EvidenceLinks submission={submission} />
                  <ReviewVerificationForm id={submission.id} />
                </li>)}
              </ul>
            )}
        </section>}
      </div>
    </main>
  );
}
