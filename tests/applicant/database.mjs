import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { PGlite } = require(require.resolve("@electric-sql/pglite", {
  paths: [process.env.SMARTHIRE_TEST_TOOLS ?? process.cwd()],
}));
const db = new PGlite();
const run = (sql) => db.exec(sql);
const rows = async (sql) => (await db.query(sql)).rows;
const id = (n) => `00000000-0000-0000-0000-00000000000${n}`;
const as = (n) => run(`reset role; set role authenticated; select set_config('request.jwt.claim.sub', '${id(n)}', false)`);
const save = "select public.save_applicant_details('Applicant','Developer','Manila',null,null)";

try {
  await run(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; grant usage on schema auth to authenticated;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb, email text,
      email_confirmed_at timestamptz, is_anonymous boolean not null default false);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    create function auth.jwt() returns jsonb language sql stable as $$
      select jsonb_build_object('aal', current_setting('request.jwt.claim.aal', true))
    $$;
    create schema storage;
    grant usage on schema storage to anon, authenticated;
    create function storage.allow_any_operation(operations text[]) returns boolean language sql stable as $$
      select coalesce(current_setting('storage.operation',true) = any(operations),false)
    $$;
    select set_config('storage.operation','object.list',false);
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
    create policy unrelated_storage_policy on storage.objects for all to public using (true) with check (true);
  `);
  for (const migration of readdirSync("supabase/migrations").filter((name) => name.endsWith(".sql")).sort()) {
    await run(readFileSync(`supabase/migrations/${migration}`, "utf8"));
  }
  await run(`
    insert into auth.users (id,email,email_confirmed_at)
    values ${[1, 2, 3, 4, 5, 6].map((n) => `('${id(n)}','${n}@example.test',${n === 3 ? "null" : "now()"})`).join(",")};
    update profiles set account_status='suspended' where id='${id(4)}';
    update profiles set role='employer' where id='${id(5)}';
    update profiles set role='admin' where id='${id(6)}';
    insert into storage.objects values ('applicant-resumes','${id(1)}/resume.pdf'), ('applicant-resumes','${id(2)}/resume.pdf');
  `);
  await as(1);
  await run(save);
  await run(save.replace("'Developer'", "'Engineer'"));
  assert.deepEqual(await rows("select headline from applicant_details"), [{ headline: "Engineer" }]);
  await run("update applicant_details set no_work_experience=true");
  await run(save);
  assert.deepEqual(await rows("select no_work_experience from applicant_details"), [{ no_work_experience: true }]);
  await run(`insert into applicant_experience(applicant_id,employer,job_title,start_date)
    values ('${id(1)}','Sample studio','Intern','2025-06-01')`);
  assert.deepEqual(await rows("select no_work_experience from applicant_details"), [{ no_work_experience: false }]);
  await run("select public.add_applicant_skills(array['Communication','Microsoft Excel','communication'])");
  await run("select public.add_applicant_skills(array['Communication','Microsoft Excel'])");
  assert.deepEqual(await rows("select name from applicant_skills order by name"), [{ name: "Communication" }, { name: "Microsoft Excel" }]);
  await assert.rejects(run("select public.add_applicant_skills(array[]::text[])"), { code: "22023" });
  await run(`insert into applicant_skills(applicant_id,name) values ('${id(1)}','TypeScript')`);
  await assert.rejects(run(`insert into applicant_skills(applicant_id,name) values ('${id(1)}','typescript')`), { code: "23505" });
  await assert.rejects(run(`update applicant_skills set applicant_id='${id(2)}'`), { code: "42501" });
  await assert.rejects(run(`insert into applicant_education(applicant_id,institution,credential,start_date,end_date)
    values ('${id(1)}','School','Degree','2025-01-01','2024-01-01')`), { code: "23514" });
  assert.deepEqual(await rows("select name from storage.objects"), [{ name: `${id(1)}/resume.pdf` }]);
  await run("select set_config('storage.operation','object.sign',false)");
  assert.deepEqual(await rows("select name from storage.objects"), []);
  await run("select set_config('storage.operation','object.get_authenticated',false)");
  assert.deepEqual(await rows("select name from storage.objects"), [{ name: `${id(1)}/resume.pdf` }]);
  await assert.rejects(run(`insert into storage.objects values ('applicant-resumes','${id(1)}/resume.pdf')`), { code: "42501" });
  assert.deepEqual(await rows("delete from storage.objects returning name"), []);
  assert.deepEqual(await rows("update storage.objects set name='forged' returning name"), []);
  await as(2);
  assert.deepEqual(await rows("select * from applicant_details"), []);
  assert.deepEqual(await rows("update applicant_details set no_work_experience=true returning applicant_id"), []);
  assert.deepEqual(await rows("delete from applicant_skills returning id"), []);
  await assert.rejects(run(`insert into applicant_skills(applicant_id,name) values ('${id(1)}','Forged')`), { code: "42501" });
  for (const n of [3, 4, 5, 6]) {
    await as(n);
    await assert.rejects(run(save), { code: "42501" });
    await assert.rejects(run("select public.add_applicant_skills(array['Teamwork'])"), { code: "42501" });
    assert.deepEqual(await rows("select * from applicant_skills"), []);
    assert.deepEqual(await rows("select name from storage.objects"), []);
  }
  await run("reset role; set role anon");
  await assert.rejects(run("select * from applicant_details"), { code: "42501" });
  assert.deepEqual(await rows("select name from storage.objects"), []);
  console.log("PASS: Applicant ownership, verification, role restrictions, personal save, constraints, and private Storage policies");
} finally {
  await db.close();
}
