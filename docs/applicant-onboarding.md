# Mandatory Applicant onboarding

Verified Applicants without a completion timestamp land at `/onboarding` after email OTP, Google sign-in, or a returning sign-in. Completed Applicants land at `/applicant`. The server checks the role and completion on direct dashboard and profile requests. Pending Applicants can still sign out, recover their account, use the wizard’s profile and PDF actions, and review historical applications. Employer onboarding and Admin MFA use their existing routes and permissions.

| Step | Required | Optional |
| --- | --- | --- |
| Personal information | Display name, verified sign-in email, professional headline and city or region | Phone and professional summary |
| Education | Choose to continue or skip. No education record is required. | Multiple records using the existing fields, including no end date for current studies |
| Skills | At least one saved, unique skill | Additional skills and existing suggestions |
| Work experience | At least one saved record or the no-experience declaration | Additional employment, internships, descriptions and an end date |
| Resume | A readable private PDF within the app’s existing upload limit | Replace, preview or download the uploaded file |
| Review | Review the saved profile and finish setup | Return to earlier steps for edits |

The wizard writes directly to the existing profile, qualification and Storage records. The verified email is read-only. Available registration or Google names prefill the existing display-name field. SmartHire currently uses initial-based profile avatars and has no Applicant photo upload. No photo is required. On a new session the wizard resumes at the first unfinished step, using persisted profile data and a marker for skipped Education.

`20261205000300_mandatory_applicant_onboarding.sql` adds two protected timestamps to `profiles`. The finish server action reads and validates the Applicant’s PDF under the existing authorization checks, then calls a service-only RPC that independently checks the profile, role, verified email, skills, experience choice and Storage object. A database trigger rejects new job applications without completed onboarding. The RPC is idempotent. Existing eligible accounts are backfilled from their saved profile and previously uploaded PDF object. Previously incomplete profiles resume at the first missing step. Historical applications and their scores are preserved. Once completed, profile edits do not reset onboarding. Applicants use My Profile to restore any data later needed to apply.

Coordinate the forward migration and application release. Review and explicitly approve the migration before applying it to any production database. The updated Auth account lookup expects the two new profile columns. The migration also blocks submissions by incomplete Applicants, so the new wizard needs to be available during the release window. Finish Setup uses the existing server-only `SUPABASE_RESUME_STORAGE_KEY`. The wizard performs no AI analysis. The existing Phase 2 recruitment workflow remains in place.

## Local checks

- Run `npm run lint`, `npm run typecheck`, `npm run build`, and `node --test tests/release.unit.mjs`.
- Run the Auth, Applicant and Employer database suites using the disposable PGlite fixture. The Employer suite applies the forward migration and checks completion, legacy backfill, protected columns and the application insert guard.
- Run `node tests/auth/browser.mjs` with the existing test tools. It covers email and Google onboarding, interrupted setup, optional fields, private PDFs, later profile edits, Employer onboarding and Admin MFA.
- Run `node tests/responsive/browser.mjs` with `SMARTHIRE_TEST_AXE=1`. It covers every wizard step at the configured widths, captures desktop and mobile screenshots, and tests a focused field in a shortened viewport.

The verification uses fictional Supabase and browser fixtures. It covers dashboard redirects, first-time profile completion, saved-progress recovery after logout, private PDF validation, later profile edits, and the preservation of existing application rows and scores. Hosted OTP delivery, Google consent and the migration rollout require separate environment verification.

ESLint, TypeScript, the production build, four unit tests and all three database suites passed. The main responsive run passed 671 viewport checks with axe enabled and retained the recruitment workflow checks for candidate ranking, duplicate submission protection and provider quota fallback.
