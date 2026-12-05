# SmartHire Agent

See [Production readiness](PRODUCTION_READINESS.md) for the optimization audit, migration order, and release checklist.

SmartHire Agent is a recruitment MVP built with Next.js App Router, TypeScript, Tailwind CSS, Supabase Auth, PostgreSQL, private Supabase Storage, and Gemini 3.1 Flash-Lite.

| Workspace | Capabilities |
| --- | --- |
| Applicant | Create a verified account, complete [mandatory onboarding](docs/applicant-onboarding.md), manage a private PDF resume, browse jobs, preview compatibility and track screening and application decisions. |
| Employer | Complete company onboarding, create and publish listings, review consented qualifications, compare candidate scores and confirm shortlisting. |
| Admin | Verify an authenticator, monitor recruitment, suspend or restore accounts, and close published listings. |

## Architecture and privacy

Next.js pages, Route Handlers, and Server Actions validate sessions and inputs. PostgreSQL RLS, verified-email checks, ownership rules, and MFA-protected functions enforce data access. Supabase serves private PDFs only through authorized app workflows. The optional fictional-only Gemini workflow screens the versioned PDF after application submission. Ranking has a separate opt-in and uses provisional résumé evidence. Applicants can report a correction in My Applications. An Employer confirms every hiring workflow decision. [Automatic screening and rollout details](docs/ai-recruitment.md)

The local, versioned matcher uses confirmed qualifications to classify exact, equivalent, related, and missing evidence. Related evidence receives half credit. Weighted scores persist at submission when shared, and recommendations depend on explicit job criteria. See the [AI architecture and evaluation](docs/ai-recruitment.md), [database structure](docs/database-schema.md), [ERD](docs/database-erd.md), and [security policies](docs/security-policies.md). The ordered SQL migrations are the authoritative schema.

## Local setup

Use Node.js 22.x and a disposable Supabase database with all repository migrations applied. Copy `.env.example` to the Git-ignored `.env.local`. Set the Supabase URL and publishable key, a server-only recovery secret of at least 32 characters, and `APP_ORIGIN` matching the browser origin. Use the matching server credentials for resume Storage, company logos, and historical company documents when testing these flows. Set `GEMINI_API_KEY` and optionally `GEMINI_MODEL` for fictional-document evaluation.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. See the [authentication guide](docs/authentication.md) for OTP, Google OAuth, and recovery templates.

## Verification and deployment

```sh
npm run lint
npm run typecheck
node --test tests/release.unit.mjs
npm run build
```

Follow the [local verification guide](docs/authentication.md#local-verification) for Playwright and PGlite setup. The [release readiness report](docs/release-readiness.md) lists results, routes, functional scope, remaining limitations, and release gates. The [deployment runbook](docs/mvp-deployment.md) gives environment variables and the coordinated GitHub, Supabase, and Vercel release sequence.

Semantic coverage is limited to supported English concepts. Compatibility percentages summarize available evidence. Gemini’s free tier is tested with fictional PDFs, and actual hosting, email delivery, and private downloads require an approved hosted smoke test. The company logo and office imagery are maintained under `public/`.

See the [Phase 4 reliability and Chrome testing guide](docs/system-reliability.md).
