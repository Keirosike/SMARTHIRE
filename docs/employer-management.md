# Employer management MVP

## Onboarding and access

Use **Get Started as an Employer** on the landing page or **Employer access** on the Applicant dashboard. Email signup uses the existing email verification code, and Google uses the existing OAuth callback. Both continue to the Employer request page after authentication. A request needs a company name and an explicit acknowledgement that approval changes the platform role from Applicant to Employer. Existing Applicant records stay stored, and the Applicant role policies restrict access once the role changes.

An active, verified Admin opens the Admin Dashboard, enrolls or verifies an authenticator, and reviews the pending queue. Check the requester’s company affiliation before approving. Approval atomically changes that exact verified Applicant to Employer and records the reviewer and decision time. A declined request leaves the Applicant role in place and permits a new submission. The first Employer sign-in after approval leads to the company profile setup.

Company owners create and edit their company profile. Existing company members with no owner assignment have read-only access. The completion indicator tracks Company Information, Location and Contact Details, and Employer Representative. Company Verification has its own status. Logo uploads accept PNG, JPEG, or WebP up to 2 MiB and store a resized WebP in a private bucket.

## Environment

| Variable | Use |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase URL for the environment being tested. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key for user-scoped Auth and data requests. |
| `APP_ORIGIN` | Exact app origin, including scheme and port where applicable. |
| `AUTH_RECOVERY_SECRET` | Existing server-only secret for password recovery. |
| `SUPABASE_RESUME_STORAGE_KEY` | Existing server-only credential for Applicant resume writes. |
| `SUPABASE_COMPANY_LOGO_STORAGE_KEY` | Server-only Supabase secret or local service-role key for logo writes, removal, and authorized reads when the hosted download endpoint hides a visible object. Company setup works without logo access. |

Use `.env.local` for local settings and the hosting provider’s secret store for deployed settings. Company reads and profile mutations use the signed-in session. Logo writes require current company ownership. If a session-scoped download fails, the logo route uses its server credential only after the caller’s Storage RLS lists the exact logo in their own company folder. Logo responses use private, no-store caching.

## Staging and deployment

1. Use a disposable local Supabase stack or approved staging project. Verify the target reference, confirm the preceding Auth and Applicant migrations are present, then review the new migration in the dry run. For hosted projects, confirm that email verification and the existing OAuth callback are configured and that app-level TOTP enrollment and verification are enabled. The repository’s local Supabase config enables TOTP. [Supabase Auth TOTP setup](https://supabase.com/docs/guides/auth/auth-mfa/totp)
2. In a read-only SQL session, check for Employers with memberships in more than one company. The migration aborts before making changes if any exist. Reconcile those memberships through a separately authorized data change.

   ```sql
   select count(*) as employers_with_multiple_companies
   from (
     select profile_id
     from public.company_members
     group by profile_id
     having count(*) > 1
   ) as conflicts;
   ```

3. Apply the forward migration in the authorized test environment before starting the new app. It adds company fields, ownership and one-company constraints, request policies, MFA-gated approval, and the private logo bucket. A company created through the app and its owner membership are written together. The deferred ownership reference blocks removing the owner membership while the company still points to it. Existing companies keep their memberships and receive no inferred owner. If a legacy company needs an owner, prepare an explicit mapping for separate approval.
4. Set the environment variables and start the app. Use separately approved Admin and Employer fixtures in hosted environments. Test request submission and status, an AAL1 Admin denial, a real TOTP upgrade, approval, cross-company isolation, and a company that reaches 100% without a website or logo. Test logo upload, replacement, removal, and unavailable access from a different company.
5. Request explicit approval before applying the migration or assigning privileges on the live project. After approval, apply the migration before deploying the matching application build.

## Local regression commands

With the browser and PostgreSQL test dependencies configured in the [authentication guide](authentication.md#local-verification), run:

```powershell
node tests/auth/database.mjs
node tests/applicant/database.mjs
node tests/employer/database.mjs
node tests/auth/browser.mjs
npm run lint
npm run typecheck
npm run build
npm audit
```

Local verification passed for all three PostgreSQL suites, the Auth and Applicant browser scenarios, and the focused Employer browser scenarios. The browser tests use mock Supabase and synthetic accounts. ESLint and TypeScript passed, and npm audit reported zero known vulnerabilities. The production build passed in an isolated copy after Windows blocked writes to the workspace build directory. Real Supabase TOTP and Storage end-to-end checks remain part of staging verification.

## Four-step company onboarding and verification

Apply `20261130000200_company_verification.sql` to a local or staging project before deploying this application version. The migration adds nullable company fields, a representative record managed by the owner, and a verification history. It keeps existing company details, account roles, and memberships. Employers with incomplete profiles start at their first incomplete step. The previous location remains visible while the employer enters their new address fields.

Set `SUPABASE_COMPANY_VERIFICATION_STORAGE_KEY` in the server environment to a server-only Supabase secret for the same project. Keep it out of browser configuration and source control. Retain the existing `SUPABASE_COMPANY_LOGO_STORAGE_KEY` and the other authentication environment variables. The migration provisions `company-verification-documents` as a private, PDF-only bucket with a 5 MiB per-file limit. Local development allows two PDFs of 5 MiB each. Vercel deployments limit the documents to 4 MiB combined to fit the default request limit. Each accepted document has an immutable path scoped to its company and submission. The app serves downloads as attachments after checking the current session and document access.

1. Sign in as an approved Employer with an owned company. Save Company Information, Location and Contact Details, and Employer Representative. Confirm the progress reaches 100% independently of verification status. Leave the year, website, social link, and logo blank to verify that they are optional.
2. Submit a DTI PDF for a sole proprietorship or an SEC PDF for a partnership or corporation. Try a malformed PDF first, then submit a readable one. A business permit can be included as a second PDF. Confirm that another employer cannot open either download URL.
3. Sign in as Admin. Confirm pending reviews and evidence are inaccessible before completing MFA. After MFA, download the evidence, reject the submission with a reason, and confirm the Employer sees that reason and can resubmit. Approve the resubmission and confirm that the Employer sees Verified. A changed company name or type requires a fresh review. If the company changes its identity during an existing review, reject that submission with a reason so the Employer can resubmit.
4. Separately test PNG or JPEG logo upload, WebP preview, replacement, reload persistence, and removal. The logo controls remain on Company Information.
5. For a future job publication feature, call `smarthire_private.can_publish_company_jobs(company_id)` from the authenticated database authorization path. It requires ownership by an active, verified Employer, a complete profile, and the latest Admin-approved verification for the current company identity.

Apply the migration to live Supabase only after approval and staging validation. Verification evidence may contain sensitive business information. Restrict access to Storage service credentials and review retention before deleting any historical evidence. Uploads with an ambiguous submission response can leave private, unlinked files. Before deleting any orphan, confirm the submission ID has no corresponding database row and no upload is in flight.

### Local verification results

- Auth, Applicant, and Employer database regressions passed in PGlite. Tests covered document isolation, direct write restrictions, Admin MFA, original submitter review prevention, rejection and resubmission, and the job publication predicate.
- Auth, Applicant, and Employer browser regressions passed with simulated Supabase. The company logo preview decoded as WebP after upload and replacement, survived refresh, and disappeared after removal. The verification flow covered malformed PDF rejection, authorized downloads, rejection and resubmission, and MFA approval.
- All 234 responsive layout checks passed across 26 page states at nine widths from 320 px to 1440 px. ESLint, TypeScript, and the production build passed. npm audit reported zero vulnerabilities.
- Hosted Auth, PostgREST, Storage, and upload size limits for the new verification flow still require staging validation.

## MVP deployment

Use GitHub pull requests, the GitHub Actions checks workflow, Vercel's Git integration, and Supabase Cloud. CI runs lint, type checks, PostgreSQL regression tests, and a production build with fixture configuration. It does not deploy schema changes or require production credentials.

1. Connect the repository to Vercel. Set the variables from `.env.example` in the appropriate environments. Keep the verification, logo, resume, Auth recovery, and Gemini credentials server-only. Set `APP_ORIGIN` and the Supabase Auth redirects to each environment's actual origin.
2. Check the migration history and review the forward SQL. Apply migrations to a remote project only after explicit approval. Validate Employer verification first with fictional companies and PDFs in the authorized environment. Keep Vercel preview deployments using an authorized test backend.
3. Merge and deploy after the required schema is present. Check company verification, one public listing, and one application with fictional data. The default Vercel path allows verification PDFs totaling up to 4 MiB. Test file limits in the deployed environment, including an existing 5 MiB Applicant resume, whose upload and download can exceed the default Vercel function limit.

## Recruitment MVP scope

**Essential.** Approved Employers complete their company profile, receive an MFA-gated Admin verification decision, and publish or close listings. Applicants browse open jobs, explicitly share their display name, email, and matched profile skills when applying, and track application status. Company owners see only their own candidates and can shortlist or decline them. Candidate ordering uses the number of explicitly listed skills matching the job requirements. The Employer makes the decision. The existing resume remains private.

Applicant resume feedback is opt-in and uses the server-only `GEMINI_API_KEY` and `GEMINI_MODEL`. Configure these only for an authorized test project first. Run the external API smoke test with a fictional PDF. The feedback is shown to the Applicant and is kept separate from hiring decisions and candidate ordering.

**Future.** Job drafts, search filters, waitlists, notifications, application attachments, applicant-side recommendations, team workflows, and richer analytics are outside this initial release.


### MVP verification status

The Auth, Applicant, Employer, and Job Management database regressions passed. The fictional Employer browser flow passed with the Storage fixture key. The recruitment browser flow covered publishing, applying, shortlisting, closing a listing, and viewing the resulting application status. Browser checks covered all nine widths across 29 page states, including the new jobs screens and the consent-based resume feedback flow with a simulated Gemini response. ESLint, TypeScript, the production build, and dependency audit passed.

The hosted verification Storage key still needs to be set in an approved deployment environment. The local Supabase CLI attempted to pull PostgREST v17.1 from three registries and could not resolve the image. Cloud Storage and the live Gemini API still need fictional-data smoke tests. Leave Gemini disabled until test credentials and provider data handling are approved.
