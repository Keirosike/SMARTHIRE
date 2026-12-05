# SmartHire MVP release readiness

Phase 4 supersedes the earlier migration snapshots below. The linked history is current through `20261205000400`. The read-only dry run identified `20261205000500_screening_reliability.sql` as pending. Hosted scheduling, authenticated Preview and production promotion remain unverified. [Phase 4 implementation and release gates](system-reliability.md)

## Phase 3 release status

The local candidate includes mandatory onboarding, consented automated PDF screening, and the Employer screening workspace. On December 5, 2026 the linked production project reported all versions through `20261205000200`. The read-only dry run identified `20261205000300_mandatory_applicant_onboarding.sql` and `20261205000400_employer_screening_workspace.sql` as pending. Hosted authentication, private Storage, processing, and full recruitment verification remain prerequisites for production promotion. [Phase 3 verification and evidence](phase-3-release-verification.md)

## Executive summary

The Applicant, Employer, Admin, and AI recruitment modules are implemented locally. The release review improved authorized PDF retrieval when private Storage responses use generic binary metadata, reduced unnecessary resume-analysis queries, added Employer and Admin loading states, and improved keyboard focus and application eligibility errors. The currently hosted site and this local release are separate verification targets.

## Objective compliance

| Official objective | Implemented behavior | Verification |
| --- | --- | --- |
| Automated resume screening | Gemini extracts skills, education, experience and evidence. Applicants review, correct, and approve entries. | Two generated fictional live fixtures cover a complete resume and sparse evidence with an embedded instruction. Browser fixtures cover approval and provider failure recovery. |
| Semantic skill matching | Confirmed qualifications are classified as exact, equivalent, related or missing against explicit requirements. | 22 labeled fictional pairs cover paraphrases, aliases, negative examples, ambiguity, and absent evidence. |
| Candidate ranking | Versioned scoring persists an application-scoped score when the Applicant opts in. Ties use submission time and Applicant ID. | Database regressions check weighted scores, tie order, consistency, consent, immutability and isolation. |
| Employer review | Job-specific candidate ranking, confirmed qualification summaries, score evidence and shortlist recommendations. | Local database and browser regression scenarios cover prerequisites, manual confirmation, status visibility, and company isolation. |

See [AI recruitment intelligence](ai-recruitment.md) for the scoring formula, weighting, semantic method and recommendation thresholds.

## Route inventory

| Area | Implemented routes |
| --- | --- |
| Public | `/`, `/jobs`, `/jobs/[id]`, `/jobs/[id]/logo` |
| Authentication | `/login`, `/signup`, `/employer-registration`, `/verify-email`, `/forgot-password`, `/reset-password`, `/auth/callback`, `/auth/confirm` |
| Applicant | `/applicant`, `/applicant/profile`, `/applicant/profile/setup`, `/applicant/resume-analysis`, `/applicant/applications`, `/applicant/settings`, `/applicant/resume` (GET, POST, DELETE), `/applicant/resume/analysis` (POST) |
| Employer | `/employer`, `/employer/company`, `/employer/company/edit`, `/employer/settings`, `/employer/logo` (GET, POST, DELETE), `/employer/jobs`, `/employer/jobs/new`, `/employer/jobs/[job]/edit`, `/employer/jobs/[job]/preview`, `/employer/jobs/[job]/candidates`, `/employer/jobs/[job]/resumes/[applicant]`, `/employer/candidates`, `/employer/shortlisted` |
| Admin and archive | `/admin`, `/admin/users`, `/admin/applicants`, `/admin/employers`, `/admin/companies`, `/admin/jobs`, `/admin/applications`, `/admin/settings`, `/company-verification/documents/[id]/[kind]` |

## Migration review

### Final optimization release check (2026-12-05)

The linked production project `joqxexbiftykjngtemyr` has all 12 earlier versions through `20261204000200`. The read-only dry run lists only `20261205000100_request_budgets_and_listing_order.sql`. The table below is retained as the historical assessment of the earlier four migrations, which are now present remotely.

```text
git ls-remote --heads origin main optimization
e5b9913f5f1c5cdad8491e57d222e244acc56e24  refs/heads/main

Production HTTP 200

npx --no-install supabase db push --linked --dry-run
DRY RUN: migrations will *not* be pushed to the database.
Would push these migrations:
 • 20261205000100_request_budgets_and_listing_order.sql

PASS: Private request counters, account isolation, role restrictions, and quota expiry
PASS: 22/22 semantic labels, scoring, recommendations, privacy and immutable application evidence
found 0 vulnerabilities
```

The release candidate is the local optimization working tree based on `e5b9913`. The public HTTP response establishes reachability of the existing deployment. No candidate commit or hosted Preview was verified. No migration was applied.

| Capstone objective | Evidence | Hosted Preview |
| --- | --- | --- |
| Extract skills, education and work experience | Live Gemini passed both generated fictional PDF fixtures, including evidence, feedback and an embedded-instruction case. Existing browser fixtures verified applicant review and confirmation. | Pending |
| Semantic skill matching | All 22 labeled equivalence and mismatch cases passed in the local database suite. | Pending |
| Rank candidates by qualifications | Local regression checks passed scoring, immutable application evidence and company isolation. | Pending |
| Employer dashboard with ranked candidates, summaries and shortlist recommendations | Local browser fixtures passed ranked review and confirmed shortlisting. Local database assertions passed recommendation and privacy checks. | Pending |

Fresh checks passed ESLint, TypeScript, three unit tests, three database suites, the production dependency audit and direct Gemini screening with fictional PDFs. The earlier optimization run supplied the production build and 594 responsive checks documented in [Production Readiness](../PRODUCTION_READINESS.md). Local browser captures are fixture evidence. Hosted screenshots require a release-candidate URL and authorized sessions.

Git ignores `.env.local` and no file with that name is tracked. The local environment supplied a Gemini credential that passed the direct provider test. No `APP_ORIGIN` entry was found in `.env.local`, so verify that Vercel sets it explicitly. The code falls back to localhost when it is absent. Hosted variable scopes, Auth redirects and templates, and the Gemini credential on Vercel require dashboard or hosted confirmation.

The forward migration adds private counters, a caller-scoped RPC, and two replacement indexes. It makes no changes to existing account or recruitment records. Index creation and removal take locks. Verify index build time and plan behavior in the approved release window. If application promotion fails after the migration, the prior application can remain active with the additive RPC and counters in place. Keep the database change in place while investigating. Any SQL rollback requires separate approval and must restore the prior indexes before removing their replacements.

### Earlier migration assessment

| Execution order | Pending migration | Existing records |
| --- | --- | --- |
| 1 | `20261203000200_profile_resume_applications.sql` | Adds explicit resume consent defaulting false. Replaces the legacy application RPC grant. |
| 2 | `20261203000300_job_discovery_metadata.sql` | Adds optional job metadata and public-logo opt-in defaulting false. |
| 3 | `20261204000100_recruitment_workspaces.sql` | Adds nullable requirements, deadlines and qualification snapshots, application ranking support, and MFA-protected monitoring. |
| 4 | `20261204000200_recruitment_intelligence.sql` | Adds versioned compatibility snapshots for opted-in submissions. Existing applications carry no new score. |

The existing schemas progress from Auth-linked profiles and company membership through Applicant profile records, archived company verification, jobs, applications, and approval-free company onboarding. The local regression suites apply migrations in order and check preservation of older application permissions, historical evidence, company isolation and stored statuses. The generated score-related columns and indexes may take table locks. Apply during the approved release window. Rolling a Vercel deployment back alone can break application submission because the new database revokes the earlier RPC grant. Preserve records and review the paired database and application rollback.

## Security, accessibility and performance

- The release tests cover verified accounts, OAuth and recovery through local fixtures, logout, duplicate submissions, application-scoped consent, company isolation, Applicant ownership, Admin MFA and suspension. Private PDF routes authorize against the session and RLS before any privileged fallback. Generic Storage content type is accepted only when the stored bytes have a PDF signature, and analysis validates the document.
- Git ignores `.env.local`. The configured server secret values did not appear in tracked or pending release files. The production build checks the synthetic Gemini marker against browser assets. Hosted server variable values and settings need confirmation in the project dashboard.
- The responsive harness detects page overflow, clipping and overlapping controls. It checks keyboard navigation, shortened form viewports, and dialog focus. Axe covers contrast, form labels, control names, alternative text and the main landmark. These are automated checks with targeted keyboard assertions.
- Resume analysis loads only skills and resume visibility for the page. Job detail checks application state and compatibility in parallel. Job discovery batches one private compatibility RPC per page, Employer application lists paginate, and the database has a per-job score index. Landing images use Next Image. Resume bytes stream from private download routes. Requests to Gemini are explicit and time-bounded, and provider quota errors leave manual workflows available.

## Local test results

| Check | Observed result |
| --- | --- |
| Unit tests | Three passed for request byte bounds, PDF signatures and invalid files, and structured screening validation. |
| Responsive and accessibility | 517 viewport checks passed across 47 page states and 11 widths from 320 to 1920 px. Axe ran the six specified rules on each state at 390 px. Keyboard and dialog checks also passed. Representative screenshots were captured for the landing page, resume review, Employer dashboard, ranked candidates and Admin workspace. |
| Integrated Applicant flow | Browser fixtures passed invalid-file handling, private Storage fallback and download, provider rate-limit and malformed-response recovery, explicit skill, education and experience approval, job discovery, a private score preview, application submission, and a duplicate response. Published job visibility followed moderation. |
| Auth, Employer, and Admin integration | Local browser fixtures passed Employer registration and OTP, company setup, draft and publication, Applicant registration and profile setup, private PDF upload and download, Google OAuth, recovery, logout, cross-company denial, ranked candidate review, confirmed shortlisting, Applicant status visibility, MFA, monitoring, and suspension/restoration. |
| Database | Auth, Applicant and Employer suites passed, including 22 semantic pairs, ranking ties, score immutability, duplicate submissions, and rejection of cross-company and Admin reads of private scores. |
| Live Gemini | Both generated fictional resumes passed. The complete resume tested skills, credential, field, dates, employers, duties, evidence and feedback. The sparse resume tested missing values and ignored embedded instructions. |
| Build and credentials | ESLint, TypeScript, unit tests and production build passed on Node.js 22. The local build generated 32 entries and reported about 103 kB of shared first-load JavaScript. The Gemini fixture marker was absent from browser assets. Five configured secret values had zero matches in candidate files and the ten Git revisions scanned before this release commit. |
| Dependency audit | Production audit passed. The full audit flagged Windows advisories in the ESLint-only transitive `cross-spawn` dependency. The lockfile now resolves 7.1.2 and the full audit reports zero vulnerabilities. [GitHub advisory](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) |

## Hosted verification and remaining release gates

The current Vercel deployment responded 200 for the homepage, jobs and sign-in, and redirected signed-out Applicant, Employer and Admin workspace requests with 307. GitHub's default branch is `main` at `50102e1`, while `master` remains at `443edfd`. The release candidate's GitHub run requires an authorized push or pull request. Authenticated release behavior, Vercel environment and Production Branch settings, Cloud OAuth, email delivery, real PostgREST filtering, and hosted upload/download limits remain release gates. Local `APP_ORIGIN` was unset and the app uses the localhost fallback. Configure the exact HTTPS origin for every hosted release environment.

The matching engine covers curated English concepts and the live extraction evaluation uses a small fictional sample. Human reviewers remain responsible for decisions. Free-tier Gemini testing uses fictional documents. Platform limits and browser checks do not establish comprehensive accessibility conformance or live capacity at scale.

Follow the [release sequence and exact commands](mvp-deployment.md#5-coordinated-release-commands) after authorization. GitHub Actions, Supabase, and Vercel are the only release services required.
