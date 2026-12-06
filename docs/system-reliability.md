# Phase 4 system reliability

## Queue and recovery

Applications remain the durable queue. Submission records consent, the private PDF version and captured job requirements before screening. A fast post-response attempt and the independently scheduled worker use the same version-scoped database claim. One invocation processes at most one résumé version. The worker checks for a verified active Applicant and current consent before spending the existing five-request-per-ten-minute analysis budget. Cached evidence skips the provider call. Claim tokens and the two-minute lease fence stale workers. Temporary failures, provider quota and budget exhaustion are rescheduled with delays, and attempts are bounded at four. An expired final claim or terminal error leaves the application available unranked. Lost responses at the provider boundary can still lead to a repeated external call after lease recovery.

## Schedule in an approved environment

Use Supabase Cron with the existing pg_net HTTP integration. In the isolated project's Vault, provision the exact allowed Preview worker URL and a random server secret of at least 32 characters. Set the same secret in Vercel as SMARTHIRE_SCREENING_CRON_SECRET. Start with a one-minute schedule and one version per invocation. Authorize the endpoint from Supabase using the bearer secret. If Preview deployment protection is active, use the project's approved automation access configuration. Keep secrets out of migration text, the CLI history and Git.

Configure the scheduled SQL using Vault secret references. Enable Cron and pg_net through the approved dashboard first.

```sql
select cron.schedule('smarthire-screening', '* * * * *', $cron$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='smarthire_worker_url'),
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name='smarthire_worker_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 45000
  )
$cron$);
```

The worker sends consented résumés to Gemini when `SMARTHIRE_RESUME_SCREENING=1`. Use `SMARTHIRE_FICTIONAL_SCREENING=1` only in an isolated fictional-only environment. Validate schedule delivery on Preview with all browser contexts closed. Supabase Cron avoids depending on Vercel Hobby sub-daily Cron scheduling. Hosting entitlement, delivery, protection and backlog capacity still require verification. [Supabase Cron](https://supabase.com/docs/guides/cron) · [Vercel limits](https://vercel.com/docs/limits)

## Corrections and retention

An Applicant reports a missing skill. The company owner checks the submitted PDF and records the verified skill and reason. The database checks authorization, consent and duplicate skills, recalculates against the frozen requirements, and records the preceding score and summary in a private revision table. The current score, rank and recommendation reflect the new evidence. Hiring decisions remain separate. Education and experience corrections still require manual review.

Call the authorized worker with mode=inventory to count unreferenced immutable PDF versions. It never returns object names or deletes bytes. Use a separate scheduled Vault URL for periodic inventory if approved. Recent temporary snapshots can appear in the count. Referenced PDFs, including those under application review, stay out of the count. Deletion eligibility, grace periods, legal holds and execution require an approved policy and coordinated cleanup. No deletion period was chosen.

## Chrome and rollout

Run npx playwright test with SMARTHIRE_HEADED=1 for actual Google Chrome and a local HTML report under playwright-report. Keep the original full Auth and responsive regressions. The fixture report excludes live credentials. The separate tests/playwright/hosted-smoke.mjs script starts three isolated Chrome contexts and pauses for authorized manual authentication on the configured Preview. It is a workspace-access smoke check. Complete OTP delivery, recovery, Google linking, MFA, uploads and the recruitment journey separately in the approved test environment. Production mutation, load tests and failure injection are outside the production smoke scope.

For repeatable production-build timing, build in a local checkout with synthetic environment values, then run Playwright with SMARTHIRE_TEST_PRODUCTION_BUILD=1 and SMARTHIRE_HEADED=1. Set SMARTHIRE_TEST_PORT to a free loopback port if 3217 is busy. The test warms each route before collecting three sequential samples per route. It measures time from navigation start to DOMContentLoaded under a local fixture and reports the median, maximum, and unexpected HTTP responses. Earlier full-page and longer sample runs timed out and were excluded. The small fixture sample is not a load test.

The linked migration history has all migrations through 20261205000400. The dry run listed only 20261205000500_screening_reliability.sql. Apply it first in an approved isolated project, verify the deployed SHA and APP_ORIGIN, Auth redirects, private Storage and server credentials, and complete hosted tests before production approval. During rollback, unschedule the new job before reverting app code to avoid overlapping legacy and new workers. Retain the forward migration and revision history while investigating. A database rollback requires separate review.

## Verified evidence

The Phase 4 worktree is based on GitHub main 3a8ad4b. The remote ref check does not identify the currently served Vercel deployment SHA. Installed Chrome reported 158.0.8127.91. Browser automation uses a fictional Supabase fixture and loopback URL. The test report records the headed browser version, URL, UTC timestamp and viewport.

- Four unit tests and three in-memory database suites passed. The database test exercised service-only claims with no Applicant browser session, quota delay, expired-lease recovery, stale-claim fencing, exhausted retries, retention inventory, rejected cross-company corrections and stored prior scores.
- Headed Chrome passed all five Phase 4 checks, including sign-in error handling and rejection of unsigned worker requests. For three warm sequential navigations per route, median and maximum DOMContentLoaded were 7,221 and 7,321 ms for /jobs, 7,189 and 7,331 ms for the filtered listing, and 185 and 212 ms for /login. None returned an unexpected HTTP status. The job listing latency remains open pending a Preview baseline.
- Direct live Gemini tests passed for both generated fictional PDFs, including sparse evidence and an embedded instruction. The live tests validate provider behavior separately from the local browser and database runs.
- The focused browser regression passed 55 viewport checks, covering candidate ranking, application filters, Admin MFA, moderation, automatic screening, duplicate application prevention and the mobile correction flow. The full Auth and responsive runs did not complete. A production-build fixture attempt stopped at signup and recovery respectively, so neither is counted as a complete pass.
- npm audit reported zero vulnerabilities. Authentication state, traces and the Playwright HTML report are excluded from Git.

Production database history and the dry run were read-only. Hosted version, OTP delivery, Google consent, recovery, MFA, scheduler execution, real multi-connection concurrency, load metrics and the full authenticated Preview journey are pending an approved isolated deployment. Local navigation timings do not measure production capacity or field Web Vitals.
