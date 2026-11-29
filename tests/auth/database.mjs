import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { PGlite } = require(require.resolve("@electric-sql/pglite", {
  paths: [process.env.SMARTHIRE_TEST_TOOLS ?? process.cwd()],
}));
const db = new PGlite();
const id = (number) => `00000000-0000-0000-0000-${String(number).padStart(12, "0")}`;
const [admin, employer, otherEmployer, applicant, unverified, anonymous] = [1, 2, 3, 4, 5, 6].map(id);
const run = (sql) => db.exec(sql);
const rows = async (sql) => (await db.query(sql)).rows;

async function actAs(userId) {
  await run(`reset role; set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false)`);
}

try {
  await run(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (
      id uuid primary key, raw_user_meta_data jsonb, email text,
      email_confirmed_at timestamptz, is_anonymous boolean not null default false
    );
    grant usage on schema auth to authenticated;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
  `);
  await run(readFileSync("supabase/migrations/20261127000100_identity_and_companies.sql", "utf8"));
  await run(`
    insert into auth.users(id,raw_user_meta_data) values
      ('${admin}', null), ('${employer}', null), ('${otherEmployer}', null),
      ('${applicant}', '{"role":"admin","account_status":"active"}');
    update auth.users set email = id::text || '@example.test', email_confirmed_at = now();
    insert into auth.users(id, email, email_confirmed_at, is_anonymous) values
      ('${unverified}', 'unverified@example.test', null, false),
      ('${anonymous}', 'anonymous@example.test', now(), true);
    update profiles set role='admin' where id='${admin}';
  `);
  await run(readFileSync("supabase/migrations/20261129000100_verified_email_authorization.sql", "utf8"));
  await run("set role anon");
  for (const table of ["profiles", "companies", "company_members"]) {
    await assert.rejects(rows(`select * from ${table}`), { code: "42501" });
  }
  for (const userId of [unverified, anonymous]) {
    await actAs(userId);
    assert.deepEqual(await rows("select id from profiles"), [{ id: userId }]);
    assert.deepEqual(await rows("update profiles set display_name='Blocked' returning id"), []);
    await assert.rejects(run("select email from auth.users"), { code: "42501" });
  }
  await actAs(applicant);
  assert.deepEqual(await rows("select role from profiles"), [{ role: "applicant" }]);
  assert.deepEqual(await rows("update profiles set display_name='Verified applicant' returning id"), [{ id: applicant }]);
  await assert.rejects(run("update profiles set role='admin'"), { code: "42501" });
  await assert.rejects(run("update profiles set account_status='suspended'"), { code: "42501" });
  await assert.rejects(run("insert into companies(name,slug) values ('Forged','forged')"), { code: "42501" });

  await actAs(admin);
  await assert.rejects(run(`update profiles set account_status='suspended' where id='${admin}'`), { code: "42501" });
  await run(`
    update profiles set role='employer' where id in ('${employer}', '${otherEmployer}');
    insert into companies(name,slug) values ('One','one'),('Two','two');
    insert into company_members(company_id,profile_id) select id,'${employer}' from companies where slug='one';
    insert into company_members(company_id,profile_id) select id,'${otherEmployer}' from companies where slug='two';
  `);
  await actAs(employer);
  assert.deepEqual(await rows("select slug from companies"), [{ slug: "one" }]);
  assert.deepEqual(await rows("select profile_id from company_members"), [{ profile_id: employer }]);
  await assert.rejects(run(`insert into company_members(company_id,profile_id) select id,'${otherEmployer}' from companies`), { code: "42501" });
  await run("delete from company_members");
  assert.equal((await rows("select * from company_members")).length, 1);
  await actAs(otherEmployer);
  assert.deepEqual(await rows("select slug from companies"), [{ slug: "two" }]);

  // Change Auth confirmation state while retaining the same caller identity.
  await run(`reset role; update auth.users set email_confirmed_at=null where id in ('${admin}', '${otherEmployer}')`);
  await actAs(otherEmployer);
  assert.deepEqual(await rows("select slug from companies"), []);
  assert.deepEqual(await rows("select profile_id from company_members"), []);
  await actAs(admin);
  assert.deepEqual(await rows("select id from profiles"), [{ id: admin }]);
  assert.deepEqual(await rows("select slug from companies"), []);
  assert.deepEqual(await rows("select profile_id from company_members"), []);
  assert.deepEqual(await rows("update profiles set account_status='suspended' returning id"), []);
  assert.deepEqual(await rows("update companies set name='Blocked' returning id"), []);
  assert.deepEqual(await rows("delete from company_members returning profile_id"), []);
  await assert.rejects(run("insert into companies(name,slug) values ('Blocked','blocked')"), { code: "42501" });
  await assert.rejects(run(`
    insert into company_members(company_id,profile_id)
    values ('${id(9)}', '${employer}')
  `), { code: "42501" });
  await run(`reset role; update auth.users set email_confirmed_at=now() where id in ('${admin}', '${otherEmployer}', '${unverified}')`);
  await actAs(unverified);
  assert.deepEqual(await rows("update profiles set display_name='Newly verified' returning id"), [{ id: unverified }]);
  await actAs(otherEmployer);
  assert.deepEqual(await rows("select slug from companies"), [{ slug: "two" }]);
  await actAs(admin);
  await run(`update profiles set account_status='suspended' where id='${employer}'`);
  await actAs(employer);
  assert.deepEqual(await rows("select slug from companies"), []);
  assert.deepEqual(await rows("select profile_id from company_members"), []);
  assert.deepEqual(await rows("select id from profiles"), [{ id: employer }]);
  assert.deepEqual(await rows("update profiles set display_name='Blocked' returning id"), []);
  console.log("PASS: PostgreSQL grants, verified-email authorization, self-escalation prevention, membership isolation and suspension");
} finally {
  await db.close();
}
