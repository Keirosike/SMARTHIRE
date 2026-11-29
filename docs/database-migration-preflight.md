# SmartHire migration preflight

## Linked production project

The installed Supabase CLI is version 3.4.0. The linked project matches the app's configured Supabase URL. The local config enables migrations, targets PostgreSQL 17, excludes `smarthire_private` from the Data API, and disables anonymous sign-ins. It enables seed configuration, but there is no `supabase/seed.sql` file. Omit seed, role, and configuration deployment options when managing this migration.

Production runs PostgreSQL 17.12. The CLI lists local version `20261127000100` with no corresponding remote version. The target already contains all three tables, both enum types, the private schema, and the enabled registration trigger. The read-only catalog comparison found matching columns and defaults, nullability, constraints, indexes, RLS policies, function definitions and grants, ownership, and triggers. PostgreSQL 18's separate catalog entries for NOT NULL constraints were compared through the column nullability flags instead. No Auth users or profiles existed at inspection time.

**Deployment decision:** reconcile history after approval. A normal push while history is missing would attempt to create objects that already exist. A history repair records a migration version and does not execute its SQL. If the live schema changes before approval, repeat the comparison and resolve any differences before recording the version.

## Commands

Run from the SmartHire workspace root. The installed CLI uses `--remote` for the linked project. Confirm that the CLI target matches the intended project before any write.

```powershell
npx --no-install supabase --version
npx --no-install supabase migration list --remote
npx --no-install supabase db query --remote --read-only --file docs/database-preflight.sql
npx --no-install supabase db query --remote --read-only --file docs/database-catalog.sql
npx --no-install supabase db push --remote --dry-run
```

The dry run previews migration history and pending files. It does not execute the SQL or catch object collisions. A preview for this production project is expected to list the initial migration until history is reconciled.

For this existing deployment, run the following only after explicit approval to change production migration history.

```powershell
npx --no-install supabase migration repair 20261127000100 --status applied --remote
npx --no-install supabase migration list --remote
npx --no-install supabase db push --remote --dry-run
npx --no-install supabase db query --remote --read-only --file docs/database-postflight.sql
```

Expect the version in both history columns and no pending migration for this baseline. On a separately approved, clean target where preflight confirms the objects are absent and the dry run lists only the expected migration, the apply command is `npx --no-install supabase db push --remote`.

## Verification and risks

- Postflight should show zero Auth users without profiles, all three tables owned by `postgres` with RLS enabled, eight policies, and one enabled profile creation trigger on `auth.users`. Before bootstrap, there should be no admin profile. Verify API grants against [the access matrix](security-policies.md).
- Test real Auth signup and signed-in Data API behavior on an approved test target. The in-memory tests used a mock Auth schema. The production catalog inspection verifies definitions and effective SQL grants. It cannot confirm the live Auth signup path or Data API schema exposure. Confirm in the dashboard that `public` is exposed, `smarthire_private` stays private, and anonymous sign-ins are disabled. Anonymous Auth users otherwise get the `authenticated` database role and can receive applicant profiles.
- The registration trigger uses only the Auth UUID. The trigger is installed before backfill, and both actions share the migration transaction. On a fresh application, installing the trigger takes a lock on `auth.users` that can block concurrent writes until the backfill commits. If applying later to a populated target, review the user count and schedule the deployment accordingly. If adding a migration-local `lock_timeout` for a new deployment, test that change on the clean target first.
- Policy helpers use an empty search path and database-owned role/status records. They are executable by `authenticated` for RLS evaluation. Trigger functions have no API-role execution grants. Profile RLS uses these helpers without recursion. Company RLS checks membership, and membership RLS does not query companies.
- Bootstrap requires separate approval. A trusted database operator verifies an existing Auth account, checks that its profile is active and has no employer memberships, then promotes that exact UUID using a privileged connection. Verify one intended profile changed and retain an operator recovery path. Privileged activity logging and MFA for administrators remain follow-up controls.

## Recovery

If a fresh apply reports a SQL failure, inspect both schema and migration history before retrying. PostgreSQL rolls back the migration's DDL and backfill on transaction failure, but CLI history infrastructure is separate. If a connection drops around commit, the outcome may be ambiguous. Confirm the schema and history independently before replay or repair.

After an applied migration, use a new forward corrective migration for policy, trigger, or grant changes. For a signup incident, correct the trigger promptly. If an approved emergency response temporarily removes it, restore it and backfill missing profiles before closing the incident.

If a history repair itself was incorrect, the history-only inverse, after approval, is `npx --no-install supabase migration repair 20261127000100 --status reverted --remote`. This leaves the schema and data in place and makes the initial version look pending again.

If a full schema teardown is explicitly approved, first verify dependencies and take an appropriate backup. In a new transactional corrective migration, remove the Auth trigger, then memberships, companies, profiles, the private functions and schema, and the two public enum types. Use explicit object names and avoid `CASCADE` so unrelated dependencies halt the teardown. This path removes SmartHire data and preserves Supabase Auth identities.

References [Supabase CLI](https://supabase.com/docs/reference/cli/introduction) and [database migration deployment](https://supabase.com/docs/guides/deployment/database-migrations).
