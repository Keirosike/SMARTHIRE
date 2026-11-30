# SmartHire Agent

SmartHire Agent is a Next.js App Router frontend for an AI-assisted recruitment platform. The landing page includes employer and applicant sections, sample roles, and an interactive FAQ.

## Local development

Copy `.env.example` to `.env.local` and fill in the Project URL and publishable key from your Supabase Cloud project's Connect dialog. Set `APP_ORIGIN` to the origin you open in the browser and generate a server-only `AUTH_RECOVERY_SECRET` as described in the [authentication guide](docs/authentication.md). Git ignores `.env.local`.

```sh
npm install
npm run dev
```

Open http://localhost:3000. Job cards contain fictional demonstration listings. The account routes handle signup, sign-in, logout, and password recovery. Applicants can manage their profile and resume. Employers can request access and manage an approved company profile. Admins review Employer requests after verifying an authenticator. See the [Employer setup and deployment guide](docs/employer-management.md).

## Supabase

Use `lib/supabase/client.ts` in Client Components and `lib/supabase/server.ts` in Server Components, Server Actions, and Route Handlers. Await the server factory so it can read the current request's cookies.

Next.js 15 middleware refreshes Supabase session cookies. The server independently checks the authenticated user's profile and routes active accounts by role. See the [authentication guide](docs/authentication.md) for Google PKCE, email verification codes, password recovery templates, and the redirect allow list.

For Applicant testing, use a disposable local Supabase instance or an approved staging project with all repository migrations applied. The Storage service must support the [operation-aware policy helpers](https://supabase.com/docs/guides/storage/schema/helper-functions). Set `SUPABASE_RESUME_STORAGE_KEY` in the server environment to that project's Supabase secret key or local service-role key. It is used only for guarded resume writes. Open the app at `APP_ORIGIN` so the resume mutation origin check succeeds. Remove a user's resume through the Storage API before administratively deleting their account, since deleting a profile only cascades to the PostgreSQL records.

## Checks

```sh
npm run lint
npm run typecheck
npm run build
```

With the test dependencies configured as described in the [authentication guide](docs/authentication.md#local-verification), run `node tests/auth/database.mjs`, `node tests/applicant/database.mjs`, and `node tests/employer/database.mjs` for database regressions. The combined `node tests/auth/browser.mjs` suite also exercises authentication, both dashboards, Admin MFA, and private file management using mock Supabase.

The three office images in `public/images/landing` are original generated images optimized as WebP.
