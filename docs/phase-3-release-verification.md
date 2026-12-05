  # Phase 3 release verification
  
  The release candidate combines mandatory Applicant onboarding, automatic consented PDF screening, and the updated Employer workspace. Local and direct provider checks support the implementation. Authenticated Preview and production verification are release gates.
  
  ## Application and security flow
  
  ```mermaid
  flowchart LR
    A[Verified Applicant] --> B[Mandatory onboarding]
    B --> C[Save application and résumé version]
    C --> D{AI consent}
    D -->|Yes| E[Claim database lease]
    D -->|No| H[Employer manual review]
    E --> F[Structured Gemini extraction]
    F --> G[Persist summary evidence and opt-in score]
    F -->|Unavailable| H
    G --> H
    H --> I[Employer confirms recruitment decision]
  ```
  
  - Onboarding checks required profile fields and a valid private PDF. Education is optional, and an Applicant can declare no work experience. Existing eligible records backfill. A database trigger protects application submission.
  - The server fingerprints the submitted bytes and keeps the version in the private bucket. The application captures consent and job requirements before processing. The worker validates structured extraction, reuses authorized stored evidence, and checks the existing request budget.
  - The scorer classifies exact, equivalent, related and missing evidence. Required items weigh 4, education and experience 3, and preferred items 1. Recommendations require evidence for every scored required item and at least 75%. Provisional scores show supporting evidence and never change hiring status.
  - Job rank is computed from stored scores with submission-time and Applicant UUID tie-breakers. Company-scoped read functions run under existing RLS and owner checks. The candidate summary is composed from the stored extraction and matching breakdown. No Gemini calls are made from dashboard reads or status refreshes.
  - Candidate and Applicant pages with pending work refresh while visible. Employer PDF preview and download share the same authorization check and resolve the same stored version. Admin monitoring remains MFA-gated and has no new private-data privileges.
  
  ## Evidence index
  
  | Evidence | Observed verification |
  | --- | --- |
  | `node --test tests/release.unit.mjs tests/auth/database.mjs tests/applicant/database.mjs tests/employer/database.mjs` | Four unit tests and three local database suites passed. The Employer suite checks the migration chain, stable rank after filtering, screening totals, company access, 22 semantic labels, protected history and consent. |
  | `node --env-file=.env.local tests/employer/resume-live.mjs --automatic` | Complete PASS and Sparse with embedded instruction PASS. The script uses generated fictional PDFs and reports boolean checks. It does not send a hosted application. |
  | `npm audit fix --package-lock-only --ignore-scripts` | Updated only the nested development dependency minimatch, from 11.0.9 to 11.0.10. The audit of the updated lockfile reported zero vulnerabilities. |
  | `npx supabase migration list --linked` and `npx supabase db push --linked --dry-run` | Read-only check on `joqxexbiftykjngtemyr` confirmed remote history through `20261205000200` and listed the two pending migrations below. |
  | `node tests/auth/browser.mjs` | Passed mandatory Applicant setup, session recovery, role routing, private résumé management, Employer onboarding, authorized versioned preview and download, confirmed shortlisting, and Admin MFA, suspension and restoration. |
  | `SMARTHIRE_TEST_AXE=1 node tests/responsive/browser.mjs` | The full browser run passed 682 viewport checks. A focused rerun passed 55 viewport checks and verified automatic Applicant refresh. Browser workflows covered assertions for automatic screening, quota fallback, job-wide rank after filtering and provisional evidence. |
  | Clean install, ESLint, TypeScript, production build and dependency audit | All passed using the updated lockfile. The production output reported 103 kB of shared first-load JavaScript. The synthetic Gemini credential marker was absent from built browser assets. The fresh audit reported zero vulnerabilities. |
  | Public hosting check | The existing production homepage returned HTTP 200 over HTTPS. Remote `main` resolved to `9148e6c`. Neither result identifies an authenticated Phase 3 deployment. |
  
  ## Performance and limitations
  
  The Employer dashboard replaces separate application-count requests with one aggregate query. Candidate pages keep server pagination and request job-wide ranks only for displayed scored applications. Automatic refresh pauses in hidden tabs and during supported modal or form submissions, and stops once no displayed work remains active. Existing public caching, private response controls, code splitting and request budgets remain in place. No production traffic or latency benchmark was run.
  
  The worker runs in a bounded Next.js post-response task. It has no independent scheduler. An interrupted job can become manual review. A later eligible submission for that version can reclaim a stale lease. Applicant correction notices preserve the original score. Automatic score revisions and Storage retention cleanup remain unimplemented. [Next.js post-response execution](https://nextjs.org/docs/app/api-reference/functions/after)
  
  ## Release sequence
  
  1. Review the exact candidate commit and CI status. Confirm a recovery point and a fallback build that already supports Applicant onboarding.
  2. Apply the full migration chain to an approved isolated Supabase project for the authenticated Preview. Set that Preview’s exact HTTPS `APP_ORIGIN`, Supabase URL and publishable key. Keep Gemini, recovery and Storage credentials server-side. Enable `SMARTHIRE_FICTIONAL_SCREENING=1` only for a fictional-only test environment.
  3. Verify email OTP delivery, Google consent and callback, recovery, MFA, private file versions and download, company isolation, automatic status refresh, provider quota fallback and manual decisions on Preview. Verify the deployment commit and browser HTTPS. Record timestamps and redacted screenshots. [Supabase Auth redirects](https://supabase.com/docs/guides/auth/redirect-urls) · [Vercel function limits](https://vercel.com/docs/functions/limitations)
  4. Obtain explicit authorization for the two pending production migrations. Recheck the target and dry-run output. Apply `20261205000300_mandatory_applicant_onboarding.sql` followed by `20261205000400_employer_screening_workspace.sql` before promoting the verified app. Stage the migration and app promotion in the same release window because the Applicant gate affects application writes.
  5. Repeat the authenticated smoke check after approval and promotion. Keep fictional screening disabled anywhere real résumés can be uploaded. Use the coordinated rollback procedure if the release fails. [Deployment runbook](mvp-deployment.md)
  
  No Phase 3 hosted Preview, production promotion, account creation or remote migration was performed during this verification.
  
  ## Phase 3 file inventory
  
  - Employer UI and authorized PDF delivery: `app/employer/page.tsx`, `app/employer/jobs/[job]/resumes/[applicant]/route.ts`, `components/employer/CandidateWorkspace.tsx`, and `components/jobs/CompatibilityBreakdown.tsx`.
  - Screening status: `app/applicant/applications/page.tsx`, `lib/jobs/screening-status.ts`, and new `components/jobs/ScreeningRefresh.tsx`.
  - Database and dependencies: new `supabase/migrations/20261205000400_employer_screening_workspace.sql` and the updated `package-lock.json`.
  - Regression coverage: `tests/auth/mock-supabase.mjs`, `tests/employer/browser.mjs`, `tests/employer/database.mjs`, and `tests/responsive/browser.mjs`.
  - Documentation: `README.md`, `PRODUCTION_READINESS.md`, `docs/ai-recruitment.md`, `docs/development-progress.md`, `docs/mvp-deployment.md`, `docs/release-readiness.md`, `docs/test-case-matrix.md` and this report.
