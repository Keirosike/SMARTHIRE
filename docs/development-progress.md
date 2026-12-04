# SmartHire development progress

## Professional interface redesign

The shared theme uses Plus Jakarta Sans, a neutral gray canvas, white cards, and consistent SmartHire blue controls. Job discovery and Employer candidate review use URL-based selection with desktop split views. Applicant home and profile have a professional identity header and dedicated tools. The existing recruitment and AI authorization boundaries remain in place. See [the interface redesign guide](ui-redesign.md).

## Phase 1 · Public website and Applicant workspace

Local `main` and its tracked GitHub branch started at `50102e1` with a clean primary worktree. The secondary `mvp-profile-resume` worktree was left untouched. The hosted Vercel homepage returned HTTP 200. Authenticated hosted workflows require a separate smoke test.

### Delivered

| Area | Routes and relevant files |
| --- | --- |
| Public website | `/`, `app/page.tsx`, `components/landing/`, and shared navigation and footer. Added keyword and location search, actual recent published listings, hiring and job discovery actions, and accurate descriptions of current AI features. |
| Job discovery | `/jobs`, `/jobs/[id]`, `components/jobs/`, and `lib/jobs/`. Added keyword, location, exact normalized skill, employment type, and work arrangement filters, stable date sorting, and pagination. Job cards and details show company, location, skills, salary when supplied, and publication date. |
| Applicant workspace | `/applicant`, `/applicant/profile`, `/applicant/profile/setup`, `/applicant/resume-analysis`, `/applicant/applications`, and `/applicant/settings`. Added responsive navigation, an account dropdown, a completion and resume sidebar, application statistics and recent statuses, independent profile editors, application search and filters, and account links. Guided Setup preserves the previous automatic step progression. |
| Authentication | Existing sign-in, Applicant and Employer registration, OTP, Google, password recovery and reset, and Admin MFA use the refreshed shared surfaces. Auth actions and role checks are preserved. |
| UI system | `components/shared/Workspace.tsx`, `ActionFeedback.tsx`, `ConfirmationDialog.tsx`, `ResponsiveTable.tsx`, and `app/globals.css`. Shared headings, cards, forms, status badges, result states, pagination, skeletons, dialog, and feedback use Inter Variable and the SmartHire palette. |
| Employer and Admin compatibility | `/employer/jobs` adds listing metadata controls. `AdminMfa` shares the refreshed form styles. The existing workspaces and recruitment decisions remain in place. |
| Regression coverage | `tests/responsive/browser.mjs`, `tests/auth/browser.mjs`, `tests/auth/mock-supabase.mjs`, and `tests/employer/`. |

### Database and privacy

- `20261203000300_job_discovery_metadata.sql` adds nullable employment type, work arrangement, and salary fields to `jobs`, plus a public-logo flag that defaults to false. It adds a draft RPC that delegates authorization and locking to the existing draft RPC. It leaves existing records and RLS policies in place.
- `/jobs/[id]/logo` resolves a company only through an anonymously visible, open job whose owner selected public logo display. The underlying bucket stays private. The route streams only that company's WebP logo and disables caching. The card uses a neutral company icon if no logo is available.
- The dedicated AI page uses the existing optional, fictional-PDF Gemini analysis. Skills and feedback are supported. Education and work experience extraction are planned for Phase 3, using the existing profile records and a review step.
- The linked Supabase dry run listed `20261203000200_profile_resume_applications.sql` and `20261203000300_job_discovery_metadata.sql` as pending. Local tests use fictional records and isolated services. Production was not changed.

### Validation

- ESLint, TypeScript, and the Next.js production build passed from a clean source fixture using synthetic configuration.
- The Auth, Applicant, and Employer database regression suites passed in PGlite. They cover verified email, ownership, company isolation, privileges, draft metadata, resume consent, and job applications.
- Browser fixtures simulate Supabase and Gemini. All 341 viewport checks passed across 31 states at 320, 360, 375, 390, 412, 430, 768, 1024, 1280, 1440, and 1920 px. Focused axe checks passed for contrast, labels, and accessible control names on nine representative screens. The checks covered keyboard focus, shortened viewports, filters, pagination, and the resume confirmation dialog.
- The Auth and Applicant browser scenarios passed, including OTP, recovery, section edits, guided progression, and private resume upload, replacement, download, and removal.
- The Employer browser scenarios passed, including onboarding, draft metadata, public listing logo opt-in, private company files, job publication, applications, shortlisting, and Admin MFA suspension and restoration.
- `.env.local` remains ignored by Git. The five configured server secrets were absent from release files, and the synthetic Gemini key was absent from browser assets. Application dependencies and hosting plans remain unchanged.

### Phase 2 handoff

- Preserve the Applicant and public surfaces, existing routes, shared folder conventions, and responsive test matrix. Extend the shared components for the Employer candidate review workspace where they fit.
- Treat application history, company isolation, and private resume links as regression gates when splitting Employer job management from candidate review.
- Before any Phase 1 release, obtain approval for the pending migrations and coordinate deployment with the application build. An approved Preview smoke test must verify actual Supabase job filtering, logo retrieval, and one complete fictional application.

## Phase 2 · Employer and Admin workspaces

### Delivered

| Area | Routes and workflow |
| --- | --- |
| Employer workspace | `/employer` now shows live company-scoped job and application totals, recent applications, job-level counts, and listing activity. `/employer/settings` shows the sign-in account and links to password recovery. |
| Company profile | `/employer/company` shows the company logo, profile, contact information, and published listings. `/employer/company/edit` preserves the guided onboarding and historical document access. Legacy Employer step links redirect to the new editor. |
| Listings | `/employer/jobs` searches and filters listings. `/employer/jobs/new`, `/employer/jobs/[job]/edit`, and `/employer/jobs/[job]/preview` use the existing owner-only draft and publish workflow. Optional structured fields appear in previews and public job detail when supplied. |
| Candidates | `/employer/candidates`, `/employer/jobs/[job]/candidates`, and `/employer/shortlisted` provide search, filters, per-job ranking, details, and manual status changes. Per-job ranking uses the existing required-skill count and orders ties by submission time. |
| Admin | `/admin` shows actual totals. `/admin/users`, `/admin/applicants`, `/admin/employers`, `/admin/companies`, `/admin/jobs`, and `/admin/applications` provide scoped views, search, filters, and pagination. Admins can suspend or restore Applicant and Employer accounts, and close published listings after confirmation. `/admin/settings` displays the verified Admin session. |
| Shared UI | Employer and Admin reuse the SmartHire sidebar, mobile disclosure, statistics, tables, filters, status badges, and confirmation dialog. |

### Migration and privacy

- `20261204000100_recruitment_workspaces.sql` adds nullable responsibilities, qualification, education, experience, and deadline fields. Deadlines run through the end of the chosen date in Philippine time and are enforced in the database, including submissions from the previous app.
- Applicants can opt in to share a snapshot of their headline, saved skills, education, and work experience with the named company for one application. The new field remains empty for earlier applications and when the Applicant skips optional sharing. Private resume access continues through the existing consented download route.
- Management reads and moderation require an active, verified Admin with MFA in the database. Monitoring returns application metadata and counts. Resume content, Applicant contact details, and AI coaching feedback do not appear in Admin monitoring.
- The linked Supabase dry run showed three pending migrations in order: `20261203000200_profile_resume_applications.sql`, `20261203000300_job_discovery_metadata.sql`, and `20261204000100_recruitment_workspaces.sql`. No remote migration was applied.

### Validation and release status

- ESLint, TypeScript, and the production build passed with synthetic configuration.
- Auth, Applicant, and Employer database regressions passed. The migration tests cover draft ownership, expired deadlines, opt-in qualification snapshots, historical application privacy, company isolation, MFA-only monitoring, and job moderation.
- All 517 responsive assertions passed across 47 page states and 11 viewport widths, including 320 px. The browser also passed the focused axe checks, nested role guards, ranked candidates, and confirmed Admin moderation. A Windows process-cleanup failure occurred after the assertions. The cleanup fix passed a separate Employer, Candidate, and Admin rerun across all 11 widths.
- The Auth and Applicant browser suite passed its authentication, profile, private resume, password recovery, and session regression scenarios using fictional fixtures.
- The Employer and Admin integration scenario passed using fictional fixtures, including onboarding, draft preview and publication, private logo and resume access, cross-company candidate rejection, opt-in qualifications, shortlisting, suspension and restoration, and job closure with retained application status.
- The local credential check found no configured server secrets in the Phase 2 staged files. Production deployment and hosted integration testing remain pending an approved release.

### Phase 3 handoff

- Extend the existing Applicant review screen to extract education and work experience from fictional resumes, then let the Applicant approve the structured entries.
- Evaluate semantic skill matching against labeled fictional examples. Surface per-requirement evidence, a versioned score explanation, and shortlist suggestions for human review. Continue enforcing application-scoped sharing.
- Verify the approved migration set and run a hosted Applicant, Employer, and MFA Admin smoke test before promotion.

## Phase 3 · AI recruitment intelligence

- Applicant resume analysis now validates the private PDF by content, handles the authorized Storage fallback, and lets Applicants review, edit, save, or dismiss extracted skills, education and work experience. Supporting excerpts and feedback stay private.
- Job discovery and detail pages show private Applicant compatibility. Employer candidate and shortlist views display versioned qualification evidence, ranking and recommendations where an Applicant opted in. Shortlist and decline actions require a confirmation dialog.
- The forward migration is `20261204000200_recruitment_intelligence.sql`. It preserves legacy applications and adds a transactional score snapshot and ranking index. The release requires the previous pending migrations in order. Hosted behaviors still need an approved release and smoke test.
- Both labeled fictional PDFs passed live Gemini extraction after the schema and ambiguous-date handling were tightened. All 22 labeled semantic pairs passed local database evaluation. Database regressions verified score reproducibility, tie order, recommendations, opt-in sharing, role isolation, and protection against overwriting stored scores.
- ESLint, TypeScript, and the production build passed. The local Auth and Employer browser integration passed, including application-scoped score display, confirmed shortlisting and private resume access. The build kept the synthetic Gemini key out of browser assets.
- All 517 viewport checks passed across 47 page states and 11 widths, with focused accessibility checks. The browser verified recovery from an unreadable PDF, a rejected session download with an authorized binary Storage fallback, provider rate limiting, and invalid structured output.
- The linked Supabase dry run listed four pending migrations. The credential scan found no configured server secrets in staged files. Production data, billing, and deployment remained unchanged.
- See [AI recruitment intelligence](./ai-recruitment.md) for the objective matrix, extraction schema, evaluation fixtures, scoring rules, and limitations.

## Phase 4 · Final integration and release readiness

- Consolidated authorized PDF retrieval and improved generic-binary handling for Applicant analysis and download and for consented Employer downloads. Reduced the analysis page to the two data reads it needs and checked compatibility and application eligibility concurrently on job details.
- Added workspace loading states, improved skip-link focus, and added unit tests to the existing CI workflow. Updated the ESLint-only transitive `cross-spawn` dependency to clear the full npm audit.
- The local database, live fictional Gemini evaluation and 517-assertion responsive and accessibility audit passed. The published site passed read-only public availability and signed-out route checks. All four pending Supabase migrations still require authorization and a coordinated release.
- The earlier homepage photo is preserved in separate local commit `8cf7e46`. The [release-readiness report](release-readiness.md) lists objective evidence, routes, security, migration order, validation and hosted limitations.
