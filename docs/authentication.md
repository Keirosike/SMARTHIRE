# SmartHire authentication

## Applicant onboarding

After a successful email or Google sign-in, the server sends incomplete Applicants to `/onboarding` and completed Applicants to `/applicant`. Employer intent and Admin MFA continue through their existing flows. See [mandatory Applicant onboarding](applicant-onboarding.md) for the required fields, recovery routes, and database authorization.

## App and Supabase settings

Set `APP_ORIGIN` to the exact app origin, such as `http://localhost:3000` for development or the HTTPS origin for a hosted deployment. Use a separate Supabase test project for local email and account testing. Generate a different server-only `AUTH_RECOVERY_SECRET` for each environment and store it in `.env.local` or the hosting provider's secret settings. Generate one with `node -p "require('node:crypto').randomBytes(32).toString('hex')"` in a private terminal. Keep server secrets out of `NEXT_PUBLIC_*` variables.

The checked-in local configuration uses `http://localhost:3000` as the Supabase **Site URL** and allows these exact redirect URLs:

- `http://localhost:3000/auth/confirm`
- `http://localhost:3000/auth/callback`

Open the app on the same scheme, hostname, and port as `APP_ORIGIN`. A browser treats `localhost` and `127.0.0.1` as separate cookie hosts. If you use a different local origin, update the app origin and both Supabase redirect entries together. For hosted environments, use the corresponding HTTPS origin and exact paths without wildcards. Enable email/password signup and **Confirm email**, keep anonymous sign-ins disabled, and configure the email OTP length to 6, expiration to 3600 seconds, and minimum resend interval to 60 seconds. Use Resend SMTP and disable link tracking on recovery emails. Match the Supabase Auth password policy to the app's minimum of eight characters with uppercase, lowercase, numbers, and symbols so direct Auth API requests receive the same checks.

For **Google**, configure the provider credentials in Supabase and add the Supabase-provided callback URL (`https://<project-ref>.supabase.co/auth/v1/callback` for the standard project domain) as an authorized redirect URI in Google Cloud. Supabase then redirects the browser to SmartHire's `/auth/callback`. While the Google app is in testing mode, the Google account must be on the test-user list. OAuth and SMTP credentials stay in their provider dashboards.

## Supabase email templates

The local CLI uses the templates in `supabase/templates/`. Install their equivalents in the hosted project's **Confirm signup** and **Reset password** templates separately.

**Confirm signup**

```html
<h2>Verify your SmartHire email</h2>
<p>Enter this six-digit code on the SmartHire verification page:</p>
<p><strong>{{ .Token }}</strong></p>
<p>This code expires after one hour. If you did not create an account, you can ignore this email.</p>
```

**Reset password**

```html
<h2>Reset your SmartHire password</h2>
<p>Follow this link to choose a new password:</p>
<a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=recovery">Reset your password</a>
<p>If you did not request a reset, you can ignore this email.</p>
```

Signup sends the code through Supabase. The app tracks the pending email address and resend time in an HTTP-only cookie while Supabase owns the code, expiry, attempt limits, and resend enforcement. The recovery request passes the absolute `/auth/confirm` URL as `.RedirectTo`. That page expects `token_hash` and `type=recovery` in the query, verifies the token after the user presses Continue, and sends the browser to `/reset-password`. Use the custom recovery link above and check its rendered destination if recovery lands on the home page or shows an invalid link. Supabase's default `.ConfirmationURL` uses a different flow. Exclude callback query strings, codes, passwords, and session cookies from request logging.

## Roles and sessions

- Public registration submits only email, password, and a display name. The existing database trigger creates the applicant profile. After verification, the app copies a validated display name to the owner's blank profile under RLS. Duplicate registrations stay on the form and direct the user to sign in or reset their password.
- Login verifies the Auth user and reads the caller's database profile. Only verified active users can enter their dashboard. A signed-in user who requests a different dashboard is redirected to their own. A suspended or missing profile fails closed.
- Google uses Supabase PKCE with a cookie-backed verifier. Complete the redirect in the same browser that initiated sign-in. Starting another PKCE flow in the same browser can replace the verifier. SmartHire uses the Auth user ID Supabase returns and leaves same-email identity linking to Supabase's verified-email policy. The app never manually links identities or looks up an application profile by email. [Supabase identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking)
- Each current dashboard page and layout checks its expected role on the server. Future Route Handlers must call `getAccount` with their server client, return 401 for a missing identity and 403 for disallowed accounts or roles, and use that same session-scoped client for record access. Verify account and role close to any protected query, since layouts can remain mounted during navigation. Existing company RLS enforces tenant boundaries independently.
- Recovery consumes a recovery token and issues a 10-minute signed HTTP-only cookie bound to the verified Supabase session ID. An ordinary login cannot use the reset form. A successful reset consumes the app's recovery proof and requests global Supabase sign-out. Logout from a dashboard ends the current session. Already-issued access tokens can remain valid until expiry, while database policies continue to evaluate current role and status.

Accounts with a verified authenticator enter a current six-digit TOTP code on the password reset form. The server verifies the code and the session-bound recovery proof before changing the password. Existing authenticator enrollment stays in place.

## Employer and administrator provisioning

1. Confirm the person's identity and email outside the app. Have them verify a standard account first.
2. For an Employer, email signup enrolls the exact signed-in account after OTP. A signed-in Applicant switching roles confirms the change. The Employer creates their company and owner membership together during setup. See the [Employer management guide](employer-management.md).
3. For the first Admin, obtain separate approval. A trusted operator verifies the exact Auth UUID and active account, checks that no employer memberships remain, then promotes that profile through a privileged database connection. Record who approved it and verify the resulting row. Public signup creates Applicant accounts.

Before exposing administrative tools, enforce administrator MFA at the appropriate application and database boundaries and record privileged actions in an append-only audit trail. Review production Auth rate limits, SMTP delivery, abuse controls, and cookie/session lifetime policies before launch.

## Local verification

The browser test runs the app on loopback with a mock Supabase endpoint. It follows a recovery link generated from the checked-in template and checks replay of a synthetic refresh token after logout. The database test applies both migrations in disposable PostgreSQL WASM with a mock Auth schema. Neither contacts Cloud. To run them from PowerShell with Microsoft Edge installed, install the test tools in a temporary directory and run:

```powershell
$env:SMARTHIRE_TEST_TOOLS = Join-Path ([System.IO.Path]::GetTempPath()) ('smarthire-auth-' + [guid]::NewGuid())
npm install --prefix $env:SMARTHIRE_TEST_TOOLS --no-save --package-lock=false --ignore-scripts playwright-core @electric-sql/pglite
node tests/auth/database.mjs
node tests/auth/browser.mjs
```

Set `SMARTHIRE_BROWSER=chrome` if using an installed Google Chrome browser.

## Live integration plan

Use a disposable or approved staging Supabase project. Confirm the project ref locally before applying the baseline and verified-email migrations in order. Configure the Auth settings, redirect URLs, and templates above. Use synthetic accounts, inboxes, and two companies. Obtain separate approval for provisioning a staging Admin or changing deployed settings. Keep staging credentials in local secret storage and record only status codes and redacted results.

1. Sign up with valid and invalid fields. Try a duplicate account, then send forged role metadata through the test Auth API and verify the profile remains `applicant`. Confirm the display name appears only on the correct profile.
2. Check Resend delivery of a six-digit signup code. Try an invalid or expired code, check the 60-second resend interval, and confirm only the latest valid code completes signup. Check invalid credentials and unverified sign-in.
3. Check refresh and dashboard access after reload. In a fresh test session with no refresh in flight, retain the current refresh token privately in an isolated test client, use the app's Sign out button, and check that protected pages redirect. In the isolated client, submit the captured token once to `POST /auth/v1/token?grant_type=refresh_token` with the staging publishable key and the token in the JSON `refresh_token` field. Expect rejection and no new session. Record only the HTTP status and error code. If testing with the old access token separately, it may still be accepted by PostgREST until its expiry. Repeat dashboard and company checks after suspending an already-signed-in account. [Supabase session behavior](https://supabase.com/docs/guides/auth/sessions)
4. Request recovery for an existing and an unknown address and confirm both show the same message. Check the delivered link uses the staging app origin and `/auth/confirm`. Opening it should show Continue, and pressing Continue should reach `/reset-password`. If mail is missing, check the staging Auth and mail provider logs for delivery or template errors. Check that ordinary sign-in, expired proof, and a used link cannot reset a password. Confirm the new password works and refresh tokens from the affected sessions are rejected after the reset.
5. Send requests to `/rest/v1/profiles`, `/rest/v1/companies`, and `/rest/v1/company_members` using the staging publishable key. Start without a user token, then repeat with each fixture's access token. Use `Prefer: return=representation` on writes to distinguish filtered zero-row updates from actual changes. Confirm anonymous access is denied, an unverified signup cannot obtain a normal password session, a verified Applicant can update only their own display name, each Employer sees only their own company and membership, and authorized Admin operations succeed. Check denied self-promotion and membership writes, zero company access for a suspended Employer, and retention of the suspended user's own profile read. Use the disposable SQL regression tests for the synthetic unverified-but-authenticated state.
6. Complete the real Google consent flow and cancellation. Verify the first Google sign-in creates one applicant profile, and repeat sign-in reuses the same Auth UUID. Test a pre-existing verified email identity and confirm Supabase's linking behavior and the original database role. Check cold requests and navigation across all three dashboard roles.

References [Supabase password-based Auth](https://supabase.com/docs/guides/auth/passwords), [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates), and [local template configuration](https://supabase.com/docs/guides/local-development/customizing-email-templates).

## Post-deployment verification

Reviewed on November 29, 2026 for Supabase project `joqxexbiftykjngtemyr` after migration `20261129000100_verified_email_authorization`.

| Check | Result | Evidence |
| --- | --- | --- |
| Deployed SQL and RLS | Pass | RLS is enabled on profiles, companies, and memberships. The deployed profile update policy and both active-role helpers require verified email. The function definitions and execute grants match the migration, and the own-profile read policy remains in place. |
| Existing account eligibility | Pass | All four active Applicant profiles meet the deployed predicate, including both Google-linked profiles. No Employer or Admin profiles were present. Interactive sign-in remains pending. |
| Live PostgREST restrictions | Pass | Signed-out reads of profiles, companies, and company memberships each returned HTTP 401 with PostgreSQL code `42501`. The public RPC lookup for the verified-email helper returned 404, and selecting its private schema returned 406. |
| Live Auth settings and rejection paths | Pass | Email and Google are enabled and `mailer_autoconfirm` is false. A signed-out user lookup returned 401, an invalid refresh token returned 400, and invalid signup and recovery hashes returned 403. |
| Live Google authorization start | Pass | Supabase returned 302 to Google with the expected Supabase provider callback. The check stopped before consent. |
| Disposable PostgreSQL regression suite | Pass | Verified and unverified accounts, role escalation, suspended account restrictions, and cross-company isolation passed. |
| Mock browser regression suite | Pass in Chrome | Signup and OTP resend, Google PKCE and callback errors, dashboard role checks, session refresh, logout and refresh-token rejection, and password recovery passed. The initial Edge run stalled and was stopped. |
| ESLint, TypeScript, production build, and npm audit | Pass | ESLint, TypeScript, and the Next.js production build exited successfully. npm audit reported zero known vulnerabilities. |
| Live authenticated flows | Pending | Successful email OTP delivery and verification, Google consent and the app callback, password recovery, logout and refresh-token reuse, and authenticated PostgREST checks require approved test sessions. |

No production account was created or modified. To finish, have an existing Applicant owner confirm normal sign-in and dashboard access, and run the live integration plan above in approved staging with two Employers in separate companies and an authorized Admin fixture. Obtain approval before creating any hosted test account or assigning privileged roles.
