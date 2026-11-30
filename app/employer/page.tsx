import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { schemas, sizes, types, steps, stepTitles, verificationColumns, type Verification } from "@/lib/employer/company";
import { companyLogoBucket, companyLogoFilename, getEmployerCompany } from "@/lib/employer/server";
import { ProfileForm, type ProfileField } from "@/components/applicant/ProfileForm";
import { CompanyLogo } from "@/components/employer/CompanyLogo";
import { VerificationForm } from "@/components/employer/VerificationForm";
import { DashboardDisclosure } from "@/components/shared/DashboardDisclosure";
import { verificationVercel, verificationVercelMaxBytes } from "@/lib/employer/verification";
import { saveCompanyStep } from "./actions";

const fields: Record<keyof typeof schemas, ProfileField[]> = {
  information: [
    { name: "name", label: "Company name", required: true, maxLength: 200 },
    { name: "industry", label: "Industry", required: true, maxLength: 120 },
    { name: "company_size", label: "Company size", required: true, options: sizes },
    { name: "company_type", label: "Company type", required: true, options: types },
    { name: "description", label: "Company description", required: true, type: "textarea", maxLength: 2000 },
    { name: "year_established", label: "Year established", maxLength: 4 },
  ],
  contact: [
    { name: "business_address", label: "Business address", required: true, maxLength: 300 },
    { name: "city", label: "City or municipality", required: true, maxLength: 120 },
    { name: "province", label: "Province", required: true, maxLength: 120 },
    { name: "contact_email", label: "Company email", required: true, type: "email", maxLength: 254 },
    { name: "contact_phone", label: "Company phone number", required: true, type: "tel", maxLength: 40 },
    { name: "website", label: "Website", type: "url", maxLength: 500 },
    { name: "social_url", label: "Social media link", type: "url", maxLength: 500 },
  ],
  representative: [
    { name: "full_name", label: "Full name", required: true, maxLength: 160 },
    { name: "designation", label: "Position or designation", required: true, maxLength: 120 },
    { name: "business_email", label: "Business email", required: true, type: "email", maxLength: 254 },
    { name: "contact_number", label: "Contact number", required: true, type: "tel", maxLength: 40 },
  ],
};

export default async function Page({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const { user } = await requireRole("employer");
  const client = await createClient();
  const { company, error } = await getEmployerCompany(client, user.id);
  const canEdit = !company || company.owner_profile_id === user.id;
  const [details, representative, verification, logo, approved] = await Promise.all([
    company ? client.from("companies").select("company_size, company_type, identity_version, year_established, business_address, city, province, social_url").eq("id", company.id).single() : null,
    company && canEdit ? client.from("company_representatives").select("full_name, designation, business_email, contact_number").eq("company_id", company.id).maybeSingle() : null,
    company && canEdit ? client.from("company_verifications").select(verificationColumns).eq("company_id", company.id)
      .order("submitted_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle().returns<Verification>() : null,
    company ? client.storage.from(companyLogoBucket).list(company.id, { search: companyLogoFilename }) : null,
    !company && !error ? client.from("employer_requests").select("company_name").eq("applicant_id", user.id)
      .eq("status", "approved").order("reviewed_at", { ascending: false }).limit(1).maybeSingle() : null,
  ]);
  const values = {
    ...company, ...details?.data, ...representative?.data,
    name: company?.name ?? approved?.data?.company_name,
    year_established: details?.data?.year_established?.toString() ?? "",
    website: company?.website ?? "", social_url: details?.data?.social_url ?? "",
  };
  const profileSteps = steps.slice(0, 3) as (keyof typeof schemas)[];
  const checks = profileSteps.map((step) => schemas[step].safeParse(values).success);
  const profileComplete = checks.every(Boolean);
  const completion = Math.round(checks.filter(Boolean).length / checks.length * 100);
  const firstIncomplete = checks.indexOf(false);
  const lastAccessible = firstIncomplete === -1 ? 3 : firstIncomplete;
  const search = await searchParams;
  const selection = steps.findIndex((step) => step === search.step);
  const index = selection >= 0 ? Math.min(selection, lastAccessible) : lastAccessible;
  const step = steps[index];
  const latest = verification?.data;
  const stale = !!latest && latest.identity_version !== details?.data?.identity_version;

  return (
    <main className="section-tint min-h-screen py-8 sm:py-12">
      <div className="mx-auto max-w-6xl space-y-5 px-4 sm:px-8">
        <header className="rounded-2xl border border-blue-100 bg-blue-50 p-5 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Employer Dashboard</h1>
          <p className="muted mt-1">Set up your company profile and submit it for verification.</p>
          {company && canEdit && <Link className="button outline mt-3" href="/employer/jobs">Manage jobs</Link>}
        </header>
        {error || details?.error || representative?.error || verification?.error ? (
          <p className="card" role="alert">Your company onboarding details could not be loaded. Refresh to try again.</p>
        ) : !canEdit ? (
          <section className="card min-w-0 break-words"><h2 className="text-xl font-bold">{company?.name}</h2>
            <p>You have member access. The company owner can edit this profile.</p>
            <p>{company?.description}</p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              {[...fields.information, ...fields.contact].map(({ name, label }) => (
                <div key={name}><dt className="font-semibold">{label}</dt><dd>{values[name as keyof typeof values] ?? "—"}</dd></div>
              ))}
            </dl>
            {company && <CompanyLogo hasLogo={logo?.data?.some(({ name }) => name === companyLogoFilename) ?? false} canEdit={false} storageAvailable={!logo?.error} />}
          </section>
        ) : (
          <div className="grid items-start gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
            <aside className="card space-y-3 lg:sticky lg:top-24">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="company-completion" className="text-sm font-bold">Profile completion</h2>
                <span className="text-lg font-bold text-blue-800">{completion}%</span>
              </div>
              <progress className="h-2 w-full accent-blue-700" aria-labelledby="company-completion" value={completion} max={100} />
              <DashboardDisclosure label="Onboarding steps">
                <nav aria-label="Company onboarding">
                  <ol className="space-y-1 text-sm">
                    {steps.map((item, i) => (
                      <li key={item}>
                        {i <= lastAccessible ? <Link href={"/employer?step=" + item} aria-current={i === index ? "step" : undefined}
                          className="flex min-h-11 items-center rounded-lg px-2 aria-[current=step]:bg-blue-50 aria-[current=step]:font-bold">
                          {i + 1}. {stepTitles[i]}
                        </Link> : <span className="muted flex min-h-11 items-center px-2">{i + 1}. {stepTitles[i]}</span>}
                      </li>
                    ))}
                  </ol>
                </nav>
              </DashboardDisclosure>
              <p className="text-sm break-words">Verification: {latest?.status === "verified" && stale ? "Resubmission needed" : latest?.status ?? "Not submitted"}</p>
            </aside>
            <div className="grid min-w-0 gap-5">
              <section className="card space-y-4" aria-labelledby="company-step-heading">
                <p className="text-sm font-semibold text-blue-800">Step {index + 1} of 4</p>
                <h2 id="company-step-heading" className="text-xl font-bold">{stepTitles[index]}</h2>
                {step === "verification" ? <VerificationForm latest={latest} stale={stale} profileComplete={profileComplete}
                  combinedLimit={verificationVercel ? verificationVercelMaxBytes : undefined}
                  registrationType={details?.data?.company_type === "Sole proprietorship" ? "DTI" : "SEC"} /> : (
                  <>
                    {step === "contact" && !values.city && company?.location && <p className="break-words text-sm">Previous location: {company.location}</p>}
                    <ProfileForm key={step} action={saveCompanyStep.bind(null, step)} fields={fields[step]}
                      values={values} label="Save and continue" />
                  </>
                )}
                {index > 0 && <Link className="button outline" href={"/employer?step=" + steps[index - 1]}>Previous step</Link>}
              </section>
              {step === "information" && (company ? <CompanyLogo hasLogo={logo?.data?.some(({ name }) => name === companyLogoFilename) ?? false}
                canEdit storageAvailable={!logo?.error} /> : <p className="card text-sm">You can upload an optional logo after saving company information.</p>)}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
