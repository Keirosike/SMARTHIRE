# SmartHire database access policies

Supabase supplies the authenticated identity through `auth.uid()`. PostgreSQL reads the caller's platform role and status from `profiles` at query time. The registration trigger inserts only the Auth UUID and relies on database defaults. User metadata plays no part in role assignment or profile creation.

Profile updates and privileged access also require a non-anonymous account with a confirmed email in `auth.users`. The policy uses the same check for password and Google identities. An authenticated caller can still read their own profile when suspended or unverified.

The migration trusts existing Auth confirmation timestamps. If confirmation was previously disabled in a target environment, review legacy accounts that may have been auto-confirmed, especially Employers and Admins, before relying on those timestamps as proof of email ownership.

| Caller | Profiles | Companies | Memberships |
| --- | --- | --- | --- |
| Signed out (`anon`) | None | None | None |
| Active applicant | Read own, update own display name | None | None |
| Active employer | Read own, update own display name | Read companies they belong to | Read own memberships |
| Active administrator | Read all, update own display name, change another user's role or account status | Read, create, rename, and change slugs | Read all, add eligible employers, remove memberships |
| Suspended user | Read own profile | None | None |

The API uses the `authenticated` database role for all signed-in users. Its column grants limit the writable fields. RLS checks the target row, and a profile trigger reserves role and status changes for active admins acting on other users, including when the caller is also an admin. Administrators never hold company memberships under this model. Membership can only be added or removed. No client can insert or delete profiles directly, delete companies, or modify identities and timestamps.

The private schema stays outside the Data API's exposed schemas. Its policy helpers take no arguments and return only booleans about the current caller's verified email or active role. They run as the migration owner with a fixed empty search path and explicit table and schema references. They can read the Auth row and check the role without exposing Auth data or evaluating profile RLS again. Company policies read membership rows, whose policies never query companies. Trigger functions have no client execution grant.

## Bootstrap and operational risks

- After approval and migration, a trusted database operator must verify the initial administrator's identity and promote that exact Auth UUID using the Supabase dashboard or another privileged database connection. No administrator is seeded. Keep an operator recovery path for administrator lockout.
- Active admins can change other users' roles and suspend other admins. Administrative account takeover therefore grants broad access. Review MFA and privileged-operation auditing before shipping administration features. The initial migration does not create audit records.
- Auth user insertion and profile creation share a transaction. An unexpected trigger, permission, or constraint error can reject signup. Test both the trigger and the existing-user backfill on Supabase Cloud after approval. Application suspension gates this schema's data access while Supabase Auth still manages sign-in and session revocation.
- A database owner and credentials with RLS bypass are outside the application role model. The migration revokes direct table grants from `service_role` for these tables. Keep privileged credentials server-side. Current browser configuration uses only the Supabase publishable key.
- Avoid authorizing company ownership from a URL, user metadata, or an SSR session check alone. Future Route Handlers should use the caller's Supabase session so database policies enforce tenant boundaries. Resume files will also need private Storage policies and scoped access.

## Verification before rollout

Test signed-out grants, applicant signup with forged role metadata, applicant self-escalation, admin self-suspension, company isolation across two employers, suspension and reactivation, duplicate memberships, role changes with existing memberships, and Auth deletion cascades. Compare target-project grants and existing Auth triggers before applying the migration. Review query behavior through the deployed Data API as well as SQL because API exposure settings are project-specific.

References [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) and [Supabase user management](https://supabase.com/docs/guides/auth/managing-user-data).

## Employer MVP additions

After the Employer migration, verified active Applicants can submit and read their own requests. A verified active Admin with an AAL2 session is required to list or review other users’ requests. The reviewed Employer promotion and its audit fields are committed together. Direct authenticated changes to platform roles require Admin MFA, and direct promotions to Employer go through request review.

Each Employer can have one company membership. Employers read only their company, and the owner can save its profile through the vetted database function. The deferred ownership reference requires the owner to be one of that company’s members. Legacy companies retain their memberships and are unassigned until an owner is explicitly approved. The private logo bucket permits scoped Employer reads and reserves writes for the guarded server upload route. See the [Employer management guide](employer-management.md).
