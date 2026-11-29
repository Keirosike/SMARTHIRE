# SmartHire Agent

SmartHire Agent is a Next.js App Router frontend for an AI-assisted recruitment platform. The landing page includes employer and applicant sections, sample roles, and an interactive FAQ.

## Local development

Copy `.env.example` to `.env.local` and fill in the Project URL and publishable key from your Supabase Cloud project's Connect dialog. Set `APP_ORIGIN` to the origin you open in the browser and generate a server-only `AUTH_RECOVERY_SECRET` as described in the [authentication guide](docs/authentication.md). Git ignores `.env.local`.

```sh
npm install
npm run dev
```

Open http://localhost:3000. Job cards contain fictional demonstration listings. The account routes handle signup, sign-in, logout, and password recovery. Dashboard routes enforce roles and show placeholders for future hiring tools.

## Supabase

Use `lib/supabase/client.ts` in Client Components and `lib/supabase/server.ts` in Server Components, Server Actions, and Route Handlers. Await the server factory so it can read the current request's cookies.

Next.js 15 middleware refreshes Supabase session cookies. The server independently checks the authenticated user's profile and routes active accounts by role. See the [authentication guide](docs/authentication.md) for Google PKCE, email verification codes, password recovery templates, and the redirect allow list.

## Checks

```sh
npm run lint
npm run typecheck
npm run build
```

The three office images in `public/images/landing` are original generated images optimized as WebP.
