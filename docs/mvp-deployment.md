# SmartHire MVP deployment

## 1. Approve the testing environment

The linked Supabase project is `joqxexbiftykjngtemyr`. It is labeled production. Confirm the approved test accounts and exact migration scope before the release. Use fictional documents and accounts you control for the hosted smoke test.

Local and remote migration history match through `20261203000100_employer_self_onboarding.sql`. The Phase 4 dry run listed `20261203000200_profile_resume_applications.sql`, `20261203000300_job_discovery_metadata.sql`, `20261204000100_recruitment_workspaces.sql`, and `20261204000200_recruitment_intelligence.sql`. Repeat the dry run and obtain approval for the exact pending files. Coordinate the migrations and app release in the same window. The profile-resume migration replaces the old application submission RPC, so the currently deployed app may temporarily be unable to accept applications until the matching code is deployed. Job forms, candidate review, Admin monitoring, and compatibility require the later migrations. If a release needs reversal, review the database and application rollback together to preserve existing recruitment records.

## 2. Prepare GitHub and Vercel

The GitHub repository is `Keirosike/SMARTHIRE`. Its default branch is `main`, and `master` is preserved. Check Vercel's Production Branch before any push, since a push there can deploy automatically. After approval, publish the reviewed commit on a Preview branch and verify its GitHub Actions run. Coordinate the approved migration before smoke-testing application submission, then promote the reviewed release after the Preview passes.

Use the following Vercel settings.

| Setting | Value |
| --- | --- |
| Framework preset | Next.js |
| Root directory | Repository root |
| Node.js version | 22.x |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | Next.js default |
| System environment variables | Enabled so the app can detect `VERCEL=1` |

GitHub Actions runs install, lint, TypeScript, unit tests, database regressions, and the build without production secrets or a migration step.

| Vercel environment variable | Value or source |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://joqxexbiftykjngtemyr.supabase.co` only if this project is approved |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key from the same Supabase project |
| `APP_ORIGIN` | Exact HTTPS origin of the stable preview or production domain, with no path |
| `AUTH_RECOVERY_SECRET` | Server-only random secret of at least 32 characters. Generate independently for each environment |
| `SUPABASE_RESUME_STORAGE_KEY` | Server-only Supabase secret credential for the same project |
| `SUPABASE_COMPANY_LOGO_STORAGE_KEY` | Server-only Supabase secret credential for the same project |
| `SUPABASE_COMPANY_VERIFICATION_STORAGE_KEY` | Server-only Supabase secret credential for historical company document download fallback |
| `GEMINI_API_KEY` | Server-only Google API key for the separate fictional-document smoke test |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite`, the model used in the live fictional PDF test and the app default |

Enter secrets directly in the hosting dashboards. Do not commit `.env.local` or copy secrets into logs or chat. Keep Gemini variables unset until the separate provider test is authorized.

## 3. Configure authentication after the preview URL is known

For a dedicated test Supabase project, set Auth → URL Configuration → Site URL to the approved Vercel origin. Add the exact URLs `<origin>/auth/callback` and `<origin>/auth/confirm`. Keep existing authorized localhost entries if still used. In Google OAuth client settings, the redirect URI is `https://joqxexbiftykjngtemyr.supabase.co/auth/v1/callback` for this linked project. Confirm that email confirmation is enabled. Preserve the Confirm Signup template with `{{ .Token }}` and compare the Reset Password template against `supabase/templates/recovery.html`. Its link sends the token hash and recovery type to the app route. Check the cloud email provider accepts the designated test inboxes.

## 4. Run the hosted smoke test after approval

1. Use test inboxes you control and fictional names such as Quinn Example and Blue Kite Workshop. Confirm Applicant OTP signup, Google sign-in, password recovery through the received link, and rejection of anonymous dashboard access after logout.
2. Upload a fictional resume under 4 MiB and confirm refresh, private download, and replacement. Confirm a file over 4 MiB is rejected with the app's size message. If a preexisting larger fictional PDF is available, confirm it still downloads through the streamed response.
3. Use a fictional Employer to complete the three profile steps and verify private logo upload. If historical company documents exist, confirm that only the company owner or an MFA-verified Admin can download them. Confirm the Admin can monitor and suspend or restore fictional accounts after MFA.
4. Publish a fictional listing with optional metadata, find it through the keyword and location filters, and confirm the cards only show the logo when enabled for that published job. Apply as the test Applicant and confirm another Employer cannot see the application. Shortlist as the owner, confirm the Applicant sees their status, and close the listing.
5. Verify Gemini separately with a fictional resume only. Set the two Gemini variables on the test Preview, redeploy, opt in as the Applicant, and review extracted skills, education, experience, supporting evidence, and feedback. Confirm the Employer sees only confirmed qualifications explicitly shared with the application and that the stored compatibility breakdown matches the Applicant preview.

Hosted resume uploads are capped at 4 MiB. Private PDF download routes stream existing documents. The original 5 MiB local resume limit and Storage policies remain in place. Hosted streaming still needs the Preview smoke test.

The linked project already has `20261203000100_employer_self_onboarding.sql`, which makes company profile completion the prerequisite for recruitment access.

## 5. Coordinated release commands

Run the following read-only checks from the reviewed release branch. On December 5, 2026, the linked project `joqxexbiftykjngtemyr` reported all migrations through `20261205000200`. The dry run listed `20261205000300_mandatory_applicant_onboarding.sql` and `20261205000400_employer_screening_workspace.sql`. Recheck the target and pending files during the release window.

```sh
git status --short --branch
git rev-parse HEAD
git ls-remote --symref origin HEAD refs/heads/main
npx supabase migration list --linked
npx supabase db push --linked --dry-run
```

After push authorization and confirmation that Vercel uses `main` for production, publish the reviewed commit on a Preview branch and open a pull request into `main`. A feature branch push alone does not trigger this repository's checks workflow. Verify that the pull request and Vercel Preview resolve to the reviewed commit. Run the smoke test on an approved isolated Supabase project with the full migration chain applied. An existing production project without the request-budget RPC returns HTTP 503 for the protected operations that depend on it.

```sh
git push origin HEAD:refs/heads/release/smarthire-mvp
```

In the production release window, confirm the recovery point, exact migration approval, and approved Vercel environment settings. When the dry run still lists the approved files, apply them. Verify remote history, then promote the same reviewed commit with the authorized normal fast-forward push. If the target branch advanced, reconcile the branch and revalidate before promotion.

```sh
npx supabase db push --linked --dry-run
npx supabase db push --linked
npx supabase migration list --linked
git push origin HEAD:refs/heads/main
```

Confirm CI and the Vercel production deployment for that commit. Run the hosted smoke test immediately after promotion. The repository review confirms how to configure these settings. Cloud settings and hosted authenticated behavior require direct verification in the approved environment.

### Rollback

Keep the last verified Applicant-onboarding build available in Vercel. The Employer workspace migration adds read-only functions, so the onboarding build can remain active with both migrations in place. A build from before onboarding cannot guide incomplete Applicants through setup, and the database will still reject their applications. Coordinate a forward fix if that is the only fallback build. Any database rollback requires separate approval and must preserve application evidence, screening outcomes, résumé versions and onboarding completion timestamps.

The app's 4 MiB production upload cap leaves room beneath the standard Vercel Functions payload limit. The Auth configuration uses exact callback and recovery URLs and the supplied email templates. [Vercel Function limits](https://vercel.com/docs/functions/limitations) · [Supabase Auth redirect configuration](https://supabase.com/docs/guides/auth/redirect-urls) · [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates)

## Frozen MVP smoke test

In Vercel, verify Preview and Production scopes separately. Set Production `APP_ORIGIN` to `https://smarthire-ph.vercel.app` and Preview `APP_ORIGIN` to its stable test URL. Add exact callback and recovery URLs to the corresponding Supabase project. Confirm the deployed build received the variables after saving them. Keep Gemini and Storage credentials server-side. Use separate Applicant, Employer and Admin sessions and let the account owner enter OTP or MFA codes. Capture only fictional screen content and redact identifiers and credential material.

For request budgets, use clean fictional accounts in the approved Preview database. Confirm one real résumé analysis, PDF upload and logo upload first. In the same ten-minute window, check that the sixth analysis request and sixteenth request of each upload type return 429 with `Retry-After`, before any Gemini request or Storage write. Use deliberately invalid payloads for the remaining attempts if the deployed route consumes budget before validating the payload. Verify a different authorized account and operation keep independent limits, an unauthorized request leaves quotas unchanged, and an authorized attempt is accepted again after expiry. Record response codes and timestamps without cookies or headers containing credentials. Run a concurrency check against the approved database before claiming cross-instance behavior.

The application reuses the Applicant's current private profile PDF. The Applicant previews it and explicitly consents to the company named on the job. Earlier applications do not grant resume access. A later profile resume replacement or removal changes what a consented Employer can see. No application uploads, cover letters, or resume versions are stored.

The profile-resume migration protects the consented resume path. The recruitment intelligence migration adds a versioned score and qualifying evidence shared for a specific application. Verify that older and unshared applications carry no new score. An Employer confirms every shortlist or decline decision.

For Phase 2 Preview, keep `GEMINI_API_KEY` and `GEMINI_MODEL` server-side and enable `SMARTHIRE_FICTIONAL_SCREENING=1` only in the approved fictional-only environment. Submit with resume sharing, AI processing and ranking selected. Confirm the application is saved first, then refresh My Applications to observe the screening status. Verify the Employer sees provisional evidence and the submitted PDF remains available after the Applicant replaces the profile résumé. Repeat for manual review without consent, screening without ranking, and provider failure. Keep the flag off anywhere real résumés can be submitted. The separate live fixture sends only generated fictional PDFs. Coordinate the Phase 2 forward migration with the application release since legacy application RPC grants are revoked.
