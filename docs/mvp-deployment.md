# SmartHire MVP deployment

## 1. Approve the testing environment

The linked Supabase project is `joqxexbiftykjngtemyr`. Its dashboard labels the target production. A read-only inventory found four Auth users, one Admin profile, one Applicant profile, one company, and two private files. Aggregate counts cannot establish that the records and files are fictional. Obtain the project owner's confirmation before using this project for the smoke test. Keep real credentials and personal data out of test fixtures.

Remote migration history includes Job Management through `20261130000300`. The revised Employer workflow is in the pending `20261203000100_employer_self_onboarding.sql` migration. It preserves existing accounts, companies, listings, applications, and historical documents. Before any authorized apply, repeat the dry run and confirm the exact filename. If a release needs reversal, preserve existing recruitment records for a separately reviewed database change.

## 2. Prepare GitHub and Vercel

GitHub repository is `Keirosike/SMARTHIRE`. GitHub's default branch is currently `master`, while the MVP work is on local `main`. Publish the reviewed commit on an approved release branch and verify the actual GitHub Actions run. Use a Preview deployment for smoke testing. Set Vercel's Production Branch to `main` only when ready to promote the reviewed MVP. Use these Vercel settings:

| Setting | Value |
| --- | --- |
| Framework preset | Next.js |
| Root directory | Repository root |
| Node.js version | 22.x |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | Next.js default |
| System environment variables | Enabled so the app can detect `VERCEL=1` |

GitHub Actions runs install, lint, TypeScript, database regressions, and the build without production secrets or a migration step.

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
| `GEMINI_MODEL` | A Gemini model ID enabled for that key with PDF input support |

Enter secrets directly in the hosting dashboards. Do not commit `.env.local` or copy secrets into logs or chat. Keep Gemini variables unset until the separate provider test is authorized.

## 3. Configure authentication after the preview URL is known

For a dedicated test Supabase project, set Auth → URL Configuration → Site URL to the approved Vercel origin. Add the exact URLs `<origin>/auth/callback` and `<origin>/auth/confirm`. Keep existing authorized localhost entries if still used. In Google OAuth client settings, the redirect URI is `https://joqxexbiftykjngtemyr.supabase.co/auth/v1/callback` for this linked project. Confirm that email confirmation is enabled. Preserve the Confirm Signup template with `{{ .Token }}` and compare the Reset Password template against `supabase/templates/recovery.html`. Its link sends the token hash and recovery type to the app route. Check the cloud email provider accepts the designated test inboxes.

## 4. Run the hosted smoke test after approval

1. Use test inboxes you control and fictional names such as Quinn Example and Blue Kite Workshop. Confirm Applicant OTP signup, Google sign-in, password recovery through the received link, and rejection of anonymous dashboard access after logout.
2. Upload a fictional resume under 4 MiB and confirm refresh, private download, and replacement. Confirm a file over 4 MiB is rejected with the app's size message. If a preexisting larger fictional PDF is available, confirm it still downloads through the streamed response.
3. Use a fictional Employer to complete the three profile steps and verify private logo upload. If historical company documents exist, confirm that only the company owner or an MFA-verified Admin can download them. Confirm the Admin can monitor and suspend or restore fictional accounts after MFA.
4. Publish a fictional listing, apply as the test Applicant, and confirm another Employer cannot see the application. Shortlist as the owner, confirm the Applicant sees their status, and close the listing.
5. Verify Gemini separately with a fictional resume only. Set the two Gemini variables on the test Preview, redeploy, opt in as the Applicant, and confirm the feedback arrives. Confirm the Employer cannot read that feedback and the candidate order still uses explicitly listed skills.

Hosted uploads are capped at 4 MiB for a resume . Both private PDF download routes stream existing documents. The original 5 MiB local resume limit and Storage policies remain in place. Hosted streaming still needs the Preview smoke test.

For the revised Employer workflow, also review and apply `20261203000100_employer_self_onboarding.sql` in the approved environment before deployment. Company profile completion replaces company approval for recruitment access.
