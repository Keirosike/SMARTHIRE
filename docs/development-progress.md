# SmartHire development progress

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
