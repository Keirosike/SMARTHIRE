# SmartHire Agent production readiness

## Phase 3 release gates

The linked project has the request-budget and automatic résumé-screening migrations. Mandatory onboarding and Employer workspace reads are the remaining pending migrations. Obtain explicit migration approval, verify the same commit in an authenticated Preview against an approved test database, and coordinate the database and application release. The earlier optimization results below describe their original verification run. [Phase 3 release assessment](docs/phase-3-release-verification.md)

Review date December 5, 2026. The review covers the Next.js route and component inventory, authentication and recruitment data access, Supabase migrations and Storage policies, build configuration, browser fixtures, and the deployment runbook. The changes are local to the `optimization` branch.

## Assessment of the 20 improvements

| Improvement | Before this review | Current classification and scope |
| --- | --- | --- |
| 1. Pagination | Server-side pagination existed for public jobs, job management, applications, candidates, and admin lists | **Partially Completed.** Public search now accepts 12, 24, or 48 results per page. Protected lists retain bounded fixed page sizes and stable ordering. Offset pagination can shift when records are added or removed between requests. |
| 2. SEO | Root metadata and public pages existed | **Partially Completed.** Public home, search, and listing metadata include canonical URLs and Open Graph data. Robots and sitemap routes are available. Private and authentication routes return a noindex header. Structured job data requires an explicit Philippines locality and supported work arrangement. The sitemap covers the most recent 1,000 published, non-closed listings, and hosted rich-result validation remains pending. |
| 3. Query optimization | Existing queries generally projected columns and used scoped joins | **Partially Completed.** Job metadata and details share a request-scoped public lookup. Date rendering reuses its formatter. Candidate job filter options and aggregate dashboard queries remain subjects for a measured production query review. |
| 4. Indexing | Owner, membership, listing, and ranking indexes existed | **Completed.** The forward migration replaces two ordering indexes with compound indexes covering the default listing and Applicant history tie-breakers. Measure substring-search plans on representative Cloud data before adding extensions or search indexes. |
| 5. Caching | Route invalidation existed. Private downloads used no-store | **Partially Completed.** The homepage caches up to three public listings for 60 seconds, invalidated on publishing, closure, moderation, and account status changes. Personalized pages and private API responses stay outside this shared cache. Hosted invalidation behavior still needs verification. |
| 6. Lazy loading | Existing Next.js image loading and on-demand dialogs | **Partially Completed.** Confirmation dialogs used by recruitment and Admin actions load on demand. Private documents and sensitive previews continue to use authorized routes. |
| 7. Code splitting | App Router route splitting and Server Components | **Partially Completed.** The confirmation dialog is split from its parent client component. No general bundle size reduction is claimed. |
| 8. Debouncing | Search and filter forms submit explicitly | **Not Applicable.** The current controls make zero queries while the user types. Debouncing would matter if results were requested on each keystroke. |
| 9. Rate limiting | Supabase Auth throttles and Gemini quota responses existed | **Partially Completed.** Atomic PostgreSQL budgets cover résumé analysis and PDF and logo uploads. Limits are shared across app instances. Hosted Auth limits and broader read-traffic protection still need verification. |
| 10. Server rendering | App Router server rendering and role-aware public navigation | **Partially Completed.** Public listing details share a server lookup and featured results are cached independently of the session. Full-page static generation is unsuitable for the current session-aware navigation without a design change. |
| 11. Image optimization | Next.js images, optimized public assets, and bounded WebP logo normalization | **Partially Completed.** Retained the existing implementation. This review did not benchmark image sizes or layout shifts. |
| 12. Skeleton loading | Shared page, workspace, and authentication skeletons | **Completed.** Existing route coverage and the delayed jobs response regression exercise skeleton appearance and dismissal. Form submits retain existing pending indicators. |
| 13. Error handling | Feature-specific errors and a themed not-found page | **Partially Completed.** Route and root boundaries offer retry and a home link, with generic user-facing error text. The build verifies the boundary entry points. Runtime fault-injection coverage is still limited. |
| 14. Input validation and sanitization | Zod, PostgREST escaping, bounded file streams, and PDF/image validators | **Partially Completed.** The page-size allowlist bounds requests, and job structured data escapes HTML and script delimiters. This review did not claim exhaustive validation of all untrusted inputs. |
| 15. Search, filtering, and sorting | Server-driven filters and URL state already existed | **Partially Completed.** Public page size persists alongside search, sorting, and pagination state. Profile and candidate search retain their existing filters. Text search at larger scale remains unmeasured. |
| 16. Optimistic updates | Server-confirmed actions and pending submission controls | **Not Implemented.** No new optimistic mutations were added. Publication, application decisions, account changes, and file operations continue to wait for server confirmation. |
| 17. Database connections | Supabase SDK uses the hosted Auth, PostgREST, and Storage endpoints | **Not Applicable.** The app opens no direct PostgreSQL connections. Direct database scripts should use the deployment connection settings documented for their environment. |
| 18. Bundle optimization | Route splitting and locally served font assets | **Partially Completed.** Dialog code is deferred. No runtime dependency was added. A comparative bundle profile remains outstanding. |
| 19. Concurrency | Unique applications and database transactions already protected recruitment writes | **Partially Completed.** The budget limiter uses one atomic upsert against a unique counter key. The in-memory suite checks exhaustion, expiry, and separation. Real concurrent Cloud requests remain unverified. |
| 20. Logging and monitoring | Platform request logs and application errors existed | **Partially Completed.** Three costly endpoints emit structured operation, status, and duration fields. Monitoring dashboards, alert thresholds, and production baselines are pending. |

## Modified areas

- **Public discovery and SEO** — `app/page.tsx`, `app/jobs/`, `app/robots.ts`, `app/sitemap.ts`, `lib/seo.ts`, `lib/jobs/`, `components/jobs/`, and `components/landing/FeaturedJobs.tsx`.
- **Request protection and timing** — `lib/http/request-budget.ts`, `lib/http/request-metrics.ts`, the résumé and logo upload routes, and the résumé analysis route.
- **Safety and recovery** — `next.config.ts`, `app/error.tsx`, `app/global-error.tsx`, and `components/shared/RouteError.tsx`.
- **Regression coverage** — `tests/employer/database.mjs`, `tests/auth/mock-supabase.mjs`, `tests/auth/browser.mjs`, `tests/employer/browser.mjs`, and `tests/responsive/browser.mjs`.

## Database and security

`20261205000100_request_budgets_and_listing_order.sql` creates private budget counters and a role-checked RPC limited to the caller’s authenticated account. Analysis is limited to five attempts per ten minutes. Each upload type allows fifteen attempts per ten minutes. Denied operations return 429; a missing or unavailable budget service returns 503. There is no anonymous access or direct authenticated access to counter rows. Existing RLS, Admin MFA, consent, company isolation, and human-controlled ranking actions are preserved. No production database operations were executed.

Response headers add MIME-sniffing protection, frame denial, origin-only cross-site referrers, and a limited browser permissions policy. A strict site-wide CSP remains outstanding. Provider credentials and personal information are excluded from the new timing records. The existing prompt-injection guard and response validation remain in place.

## Verification

| Check | Result |
| --- | --- |
| ESLint and TypeScript | Passed. |
| Dependency audit | Full audit and production-only audit both reported zero vulnerabilities. |
| Production build | Passed with fixture environment settings. The output reported about 103 kB of shared first-load JavaScript. |
| Unit and database | Three unit checks and three database suites passed. This includes 22 semantic labels, role and ownership checks, immutable evidence, duplicate submission rejection, and the new request-budget cases. |
| Responsive and accessibility | All 594 viewport checks across 54 page states and 11 widths passed with axe enabled. A focused follow-up passed 44 checks and verified the sitemap, public structured data, private noindex header, configurable pagination, and streamed authorization redirects. |
| Recruitment browser verification | Fixture-based runs passed sign-in, OTP, recovery, Applicant profile changes and private résumé management, Employer onboarding and private logo management, job publication, application submission, duplicate prevention, private candidate résumé access, ranking and shortlisting, and MFA-gated Admin suspension and restoration. |

Platform references include [Next.js cache behavior](https://nextjs.org/docs/15/app/api-reference/functions/unstable_cache) and [Google JobPosting requirements](https://developers.google.com/search/docs/appearance/structured-data/job-posting).

## Checklist before production

- [ ] Review and explicitly approve the forward migration. Apply it before deploying code that calls the new RPC.
- [ ] Confirm `APP_ORIGIN` is the exact public HTTPS origin so canonical URLs, callbacks, and same-origin checks agree.
- [ ] Check the effective Supabase Auth throttles, redirect allowlist, and server-only credentials without printing their values.
- [ ] Run a Vercel Preview smoke test for role redirects, Admin MFA, private file flows, Google OAuth, recovery, and the full fictional recruitment workflow.
- [ ] Exercise concurrent requests against an approved nonproduction PostgreSQL instance and review query plans with representative volumes.
- [ ] Validate the sitemap, response headers, job structured data, and cache invalidation on the hosted preview. Configure log alerts and review latency before setting budgets.

**Release assessment:** Candidate for local and preview verification. Production promotion requires migration approval and a hosted smoke test. No production latency or capacity numbers are claimed.
