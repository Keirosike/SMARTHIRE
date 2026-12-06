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
const id = (n) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`;
const as = (n, aal = "aal1") => run(`reset role; set role authenticated;
  select set_config('request.jwt.claim.sub', '${id(n)}', false), set_config('request.jwt.claim.aal', '${aal}', false)`);
const save = (name, website = "null") => `select public.save_my_company('${name}', 'Retail', 'Local business', 'Manila', ${website}, 'contact@example.test', null) as id`;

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
    create schema storage; grant usage on schema storage to anon, authenticated;
    create function storage.allow_any_operation(operations text[]) returns boolean language sql stable as $$
      select coalesce(current_setting('storage.operation',true) = any(operations),false)
    $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text, version text);
    alter table storage.objects enable row level security;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
    create policy unrelated_storage_policy on storage.objects for all to public using (true) with check (true);
    select set_config('storage.operation','object.get_authenticated',false);
  `);
  const migrations = readdirSync("supabase/migrations").filter((name) => name.endsWith(".sql")).sort();
  const phase5 = "20261130000100_employer_management.sql";
  for (const migration of migrations.filter((name) => name < phase5)) await run(readFileSync(`supabase/migrations/${migration}`, "utf8"));

  await run(`
    insert into auth.users (id,email,email_confirmed_at) values
      ${[1, 2, 3, 4, 5, 6, 7].map((n) => `('${id(n)}','${n}@example.test',${n === 5 ? "null" : "now()"})`).join(",")};
    update profiles set role='admin' where id='${id(1)}';
    update profiles set role='employer' where id in ('${id(3)}', '${id(4)}');
    update profiles set account_status='suspended' where id='${id(6)}';
    insert into companies (id,name,slug) values ('${id(90)}','Legacy company','legacy-company');
    insert into company_members (company_id,profile_id) values ('${id(90)}','${id(4)}');
  `);
  for (const migration of migrations.filter((name) => name >= phase5 && name < "20261203000100")) await run(readFileSync(`supabase/migrations/${migration}`, "utf8"));
  assert.deepEqual(await rows(`select owner_profile_id from companies where id='${id(90)}'`), [{ owner_profile_id: null }]);

  await as(2);
  await assert.rejects(run("insert into employer_requests (company_name,acknowledgement) values ('Company One',false)"), { code: "23514" });
  await assert.rejects(run(`insert into employer_requests (applicant_id,company_name,acknowledgement) values ('${id(7)}','Forged',true)`), { code: "42501" });
  const [{ id: requestId }] = await rows("insert into employer_requests (company_name,acknowledgement) values ('Company One',true) returning id");
  await assert.rejects(run("insert into employer_requests (company_name,acknowledgement) values ('Duplicate',true)"), { code: "23505" });
  await assert.rejects(run(`select review_employer_request('${requestId}','approved')`), { code: "42501" });
  await assert.rejects(run("update profiles set role='admin'"), { code: "42501" });
  await assert.rejects(run(save("Unauthorized")), { code: "42501" });

  await as(1);
  assert.deepEqual(await rows("select id from employer_requests"), []);
  await assert.rejects(run(`select review_employer_request('${requestId}','approved')`), { code: "42501" });
  await assert.rejects(run(`update profiles set role='employer' where id='${id(2)}'`), { code: "42501" });
  await as(1, "aal2");
  assert.deepEqual(await rows("select id from employer_requests"), [{ id: requestId }]);
  await assert.rejects(run(`update profiles set role='employer' where id='${id(2)}'`), { code: "42501" });
  await run(`select review_employer_request('${requestId}','approved')`);
  await assert.rejects(run(`select review_employer_request('${requestId}','approved')`), { code: "22023" });
  assert.deepEqual(await rows(`select role from profiles where id='${id(2)}'`), [{ role: "employer" }]);
  assert.deepEqual(await rows("select status, reviewed_by from employer_requests"), [{ status: "approved", reviewed_by: id(1) }]);

  await as(2);
  const [{ id: companyOne }] = await rows(save("Company One"));
  assert.deepEqual(await rows(save("Company One edited")), [{ id: companyOne }]);
  assert.deepEqual(await rows("select name, owner_profile_id, website from companies"),
    [{ name: "Company One edited", owner_profile_id: id(2), website: null }]);
  await assert.rejects(run(save("Unsafe website", "'javascript:invalid'")), { code: "23514" });
  await assert.rejects(run("update profiles set role='admin'"), { code: "42501" });
  await assert.rejects(run("insert into companies(name,slug) values ('Forged','forged')"), { code: "42501" });

  await as(3);
  const [{ id: companyTwo }] = await rows(save("Company Two"));
  assert.deepEqual(await rows("select name from companies"), [{ name: "Company Two" }]);
  assert.deepEqual(await rows(`update companies set name='Forged' where id='${companyOne}' returning id`), []);
  assert.deepEqual(await rows("select company_id from company_members"), [{ company_id: companyTwo }]);
  assert.deepEqual(await rows("select id from employer_requests"), []);
  await as(4);
  assert.deepEqual(await rows("select name from companies"), [{ name: "Legacy company" }]);
  await assert.rejects(run(save("Cannot claim legacy company")), { code: "42501" });

  await as(1, "aal2");
  await assert.rejects(run(`insert into company_members(company_id,profile_id) values ('${companyTwo}','${id(2)}')`), { code: "23505" });
  await assert.rejects(run(`delete from company_members where profile_id='${id(2)}'`), { code: "23503" });
  await run(`reset role; insert into storage.objects values
    ('company-logos','${companyOne}/logo.webp'), ('company-logos','${companyTwo}/logo.webp'),
    ('company-logos','${id(90)}/logo.webp')`);
  await as(2);
  assert.deepEqual(await rows("select name from storage.objects"), [{ name: `${companyOne}/logo.webp` }]);
  await assert.rejects(run(`insert into storage.objects values ('company-logos','${companyOne}/logo.webp')`), { code: "42501" });
  await run("select set_config('storage.operation','object.sign',false)");
  assert.deepEqual(await rows("select name from storage.objects"), []);
  await run("select set_config('storage.operation','object.get_authenticated',false)");
  const onboarding = (step, fields) => run(`select save_company_onboarding_step('${step}', '${JSON.stringify(fields)}')`);
  const information = { name: "Company One edited", industry: "Retail", description: "Local business",
    company_type: "Sole proprietorship", company_size: "1–10", year_established: "2001" };
  const gate = async (allowed) => assert.deepEqual(
    await rows(`select smarthire_private.can_publish_company_jobs('${companyOne}') as allowed`), [{ allowed }],
  );
  const evidence = (submission) => `${companyOne}/${submission}/registration.pdf`;
  const submit = (submission) => run(`select submit_company_verification('${companyOne}','${submission}','DTI','1234',false)`);
  const review = (submission, decision, reason = "null") => run(`select review_company_verification('${submission}','${decision}',${reason})`);
  const publish = `select publish_job('${companyOne}', 'Workshop assistant', 'Manila', 'Help with customer orders', array['Communication','Excel']) as id`;
  await gate(false);
  await assert.rejects(run(publish), { code: "42501" });
  await assert.rejects(submit(id(91)), { code: "42501" });
  await onboarding("information", information);
  await onboarding("contact", { business_address: "24 Elm Street", city: "Manila", province: "Metro Manila",
    contact_email: "company@example.test", contact_phone: "0212345678" });
  await onboarding("representative", { full_name: "Sample Representative", designation: "Manager",
    business_email: "manager@example.test", contact_number: "0212345678" });
  assert.deepEqual(await rows("select location, website, social_url from companies"), [{ location: "Manila", website: null, social_url: null }]);
  await gate(false);
  await assert.rejects(submit(id(91)), { code: "22023" });
  await assert.rejects(run(`insert into storage.objects values ('company-verification-documents','${evidence(id(91))}')`), { code: "42501" });
  await run(`reset role; insert into storage.objects values
    ('company-verification-documents','${evidence(id(91))}'), ('company-verification-documents','${evidence(id(92))}')`);
  await as(2);
  await submit(id(91));
  await assert.rejects(submit(id(92)), { code: "23505" });
  await assert.rejects(review(id(91), "verified"), { code: "42501" });
  // Owner roles are pinned by membership. Simulate an original submitter now serving as Admin.
  await run(`reset role; update company_verifications set submitted_by='${id(1)}' where id='${id(91)}'`);
  await as(1, "aal2");
  await assert.rejects(review(id(91), "verified"), { code: "22023" });
  await run(`reset role; update company_verifications set submitted_by='${id(2)}' where id='${id(91)}'`);
  await as(2);
  assert.deepEqual(await rows("select name from storage.objects where bucket_id='company-verification-documents'"), [{ name: evidence(id(91)) }]);
  await run("select set_config('storage.operation','object.sign',false)");
  assert.deepEqual(await rows("select name from storage.objects where bucket_id='company-verification-documents'"), []);
  await run("select set_config('storage.operation','object.get_authenticated',false)");
  await as(3);
  assert.deepEqual(await rows("select id from company_verifications"), []);
  assert.deepEqual(await rows("select full_name from company_representatives"), []);
  assert.deepEqual(await rows("select name from storage.objects where bucket_id='company-verification-documents'"), []);
  await assert.rejects(submit(id(92)), { code: "42501" });
  await as(1);
  assert.deepEqual(await rows("select id from company_verifications"), []);
  await assert.rejects(review(id(91), "verified"), { code: "42501" });
  await as(1, "aal2");
  assert.deepEqual(await rows("select name from storage.objects where bucket_id='company-verification-documents'"), [{ name: evidence(id(91)) }]);
  await assert.rejects(review(id(91), "rejected"), { code: "23514" });
  await review(id(91), "rejected", "'Registration number is unclear'");
  await as(2);
  assert.deepEqual(await rows("select rejection_reason from company_verifications"), [{ rejection_reason: "Registration number is unclear" }]);
  await submit(id(92));
  await gate(false);
  await as(1, "aal2");
  await review(id(92), "verified");
  await as(2);
  await gate(true);
  const [{ id: job }] = await rows(publish);
  const apply = `select apply_for_job('${job}',true)`;
  await assert.rejects(run(apply), { code: "42501" });
  await run("reset role; set role anon");
  assert.deepEqual(await rows("select title from jobs"), [{ title: "Workshop assistant" }]);
  await assert.rejects(rows("select contact_email from job_applications"), { code: "42501" });
  await as(5);
  await assert.rejects(run(apply), { code: "42501" });
  await as(6);
  await assert.rejects(run(apply), { code: "42501" });
  await as(7);
  await run("select save_applicant_details('Fictional Applicant','Assistant','Manila',null,null)");
  await run("select add_applicant_skills(array['Communication','Unrelated'])");
  await assert.rejects(run(`select apply_for_job('${job}',false)`), { code: "42501" });
  await run(apply);
  await assert.rejects(run(apply), { code: "23505" });
  assert.deepEqual(await rows("select matched_skills, required_skill_count, status from job_applications"),
    [{ matched_skills: ["communication"], required_skill_count: 2, status: "submitted" }]);
  assert.deepEqual(await rows("update job_applications set status='shortlisted' returning status"), []);
  await as(3);
  assert.deepEqual(await rows("select contact_email from job_applications"), []);
  await assert.rejects(run(`select close_job('${job}')`), { code: "42501" });
  await as(2);
  assert.deepEqual(await rows("update job_applications set status='shortlisted' returning status"), [{ status: "shortlisted" }]);
  await run(`select close_job('${job}')`);
  await as(7);
  assert.deepEqual(await rows("select id from jobs"), []);
  assert.deepEqual(await rows("select status, job_title from job_applications"), [{ status: "shortlisted", job_title: "Workshop assistant" }]);
  await assert.rejects(run(apply), { code: "22023" });
  await as(2);
  await onboarding("information", { ...information, name: "Changed company identity" });
  await gate(false);
  await onboarding("information", information);
  await gate(false);
  await run(`reset role; update profiles set account_status='suspended' where id='${id(2)}'`);
  await as(2);
  assert.deepEqual(await rows("select name from companies"), []);
  assert.deepEqual(await rows("select name from storage.objects"), []);
  await assert.rejects(run(save("Suspended owner")), { code: "42501" });
  for (const n of [5, 6]) {
    await as(n);
    await assert.rejects(run("insert into employer_requests (company_name,acknowledgement) values ('Ineligible',true)"), { code: "42501" });
  }
  await as(7);
  const [{ id: declineId }] = await rows("insert into employer_requests (company_name,acknowledgement) values ('Company Three',true) returning id");
  await as(1, "aal2");
  await run(`select review_employer_request('${declineId}','declined')`);
  await as(7);
  assert.deepEqual(await rows("select status from employer_requests"), [{ status: "declined" }]);
  assert.deepEqual(await rows("select role from profiles"), [{ role: "applicant" }]);
  await run("reset role; set role anon");
  await assert.rejects(rows("select * from employer_requests"), { code: "42501" });
  assert.deepEqual(await rows("select name from storage.objects"), []);

  await run("reset role");
  await run(readFileSync("supabase/migrations/20261203000100_employer_self_onboarding.sql", "utf8"));
  await as(1, "aal2");
  await assert.rejects(run("select enroll_employer()"), { code: "42501" });
  await assert.rejects(run(`select review_employer_request('${declineId}','approved')`), { code: "42501" });
  await assert.rejects(run(`select admin_set_account_status('${id(1)}','suspended')`), { code: "22023" });
  for (const n of [5, 6]) {
    await as(n);
    await assert.rejects(run("select enroll_employer()"), { code: "42501" });
  }
  await as(7);
  await assert.rejects(run("insert into employer_requests (company_name,acknowledgement) values ('Retired',true)"), { code: "42501" });
  await assert.rejects(run(`select admin_set_account_status('${id(2)}','suspended')`), { code: "42501" });
  await as(1);
  await assert.rejects(run("select admin_recruitment_overview()"), { code: "42501" });
  assert.deepEqual(await rows("select id from profiles"), [{ id: id(1) }]);
  assert.deepEqual(await rows("select id from companies"), []);
  assert.deepEqual(await rows("select company_id from company_members"), []);
  await assert.rejects(run(`select admin_set_account_status('${id(2)}','active')`), { code: "42501" });
  await assert.rejects(run(`update profiles set account_status='active' where id='${id(2)}'`), { code: "42501" });
  await as(1, "aal2");
  const [{ overview }] = await rows("select admin_recruitment_overview() as overview");
  assert.equal(overview.companies.some(({ id }) => id === companyOne), true);
  assert.equal(overview.jobs.some(({ id }) => id === job), true);
  assert.equal(overview.accounts.some(({ account_status }) => account_status === "suspended"), true);
  assert.equal(JSON.stringify(overview).includes("contact_email"), false);
  await run(`select admin_set_account_status('${id(2)}','active')`);
  await as(2);
  await gate(true);
  assert.deepEqual(await rows(`select id from company_verifications where id='${id(92)}'`), [{ id: id(92) }]);
  assert.deepEqual(await rows(`select name from storage.objects where name='${evidence(id(92))}'`), [{ name: evidence(id(92)) }]);
  await assert.rejects(submit(id(93)), { code: "42501" });
  const [{ id: draft }] = await rows(`select save_job_draft('${companyOne}',null,'New workshop role','Manila','Work with customers',array['Excel']) as id`);
  await as(3);
  assert.deepEqual(await rows(`select id from jobs where id='${draft}'`), []);
  await assert.rejects(run(`select save_job_draft('${companyTwo}',null,'Incomplete','Manila','Test',array['Excel'])`), { code: "42501" });
  await as(7);
  await assert.rejects(run(`select apply_for_job('${draft}',true)`), { code: "22023" });
  await as(2);
  await run(`select publish_job_draft('${draft}')`);
  await as(7);
  await run(`select apply_for_job('${draft}',true)`);
  await as(2);
  assert.deepEqual(await rows(`update job_applications set status='shortlisted' where job_id='${draft}' returning status`),
    [{ status: "shortlisted" }]);
  await as(1, "aal2");
  await run(`select admin_set_account_status('${id(2)}','suspended')`);
  await as(2);
  assert.deepEqual(await rows("select contact_email from job_applications"), []);
  await as(7);
  assert.deepEqual(await rows(`select id from jobs where id='${draft}'`), []);
  await assert.rejects(run(`select apply_for_job('${draft}',true)`), { code: "22023" });
  assert.deepEqual(await rows(`select status from job_applications where job_id='${draft}'`), [{ status: "shortlisted" }]);
  await run("select enroll_employer(); select enroll_employer()");
  assert.deepEqual(await rows("select role from profiles"), [{ role: "employer" }]);
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261203000200_profile_resume_applications.sql", "utf8"));
  await run(`insert into auth.users(id,email,email_confirmed_at) values ('${id(8)}','resume-applicant@example.test',now())`);
  await as(1, "aal2");
  await run(`select admin_set_account_status('${id(2)}','active')`);
  await as(8);
  await run("select save_applicant_details('Demo Applicant','Assistant','Manila',null,null)");
  await run("select add_applicant_skills(array['Microsoft Excel'])");
  const applyWithResume = `select apply_with_profile_resume('${draft}','${companyOne}',true)`;
  await assert.rejects(run(applyWithResume), { code: "22023" });
  await assert.rejects(run(`select apply_for_job('${draft}',true)`), { code: "42501" });
  await run(`reset role; insert into storage.objects values ('applicant-resumes','${id(8)}/resume.pdf')`);
  await as(8);
  await assert.rejects(run(applyWithResume.replace("true", "false")), { code: "42501" });
  await assert.rejects(run(applyWithResume.replace(companyOne, companyTwo)), { code: "22023" });
  await run(applyWithResume);
  await assert.rejects(run(applyWithResume), { code: "23505" });
  await as(2);
  assert.deepEqual(await rows(`select share_profile_resume, matched_skills from job_applications where applicant_id='${id(8)}'`),
    [{ share_profile_resume: true, matched_skills: ["excel"] }]);
  assert.deepEqual(await rows(`select share_profile_resume from job_applications where applicant_id='${id(7)}' and job_id='${draft}'`),
    [{ share_profile_resume: false }]);
  await as(3);
  assert.deepEqual(await rows(`select applicant_id from job_applications where share_profile_resume`), []);
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261203000300_job_discovery_metadata.sql", "utf8"));
  const draftDetails = (company, job, type = "Full-time") =>
    `select save_job_draft_details('${company}',${job ? `'${job}'` : "null"},'Discovery role','Manila','Test listing',array['Excel'],'${type}','Hybrid','PHP 30,000 per month',true) as id`;
  await as(3);
  await assert.rejects(run(draftDetails(companyOne, null)), { code: "42501" });
  await as(8);
  await assert.rejects(run(draftDetails(companyOne, null)), { code: "42501" });
  await as(2);
  await assert.rejects(run(draftDetails(companyOne, null, "Invalid")), { code: "23514" });
  const [{ id: discovery }] = await rows(draftDetails(companyOne, null));
  assert.deepEqual(await rows(`select show_company_logo, employment_type from jobs where id = '${draft}'`),
    [{ show_company_logo: false, employment_type: null }]);
  await run("reset role; set role anon");
  assert.deepEqual(await rows(`select id from jobs where id = '${discovery}'`), []);
  await as(2);
  await run(`select publish_job_draft('${discovery}')`);
  await assert.rejects(run(draftDetails(companyOne, discovery)), { code: "42501" });
  await run("reset role; set role anon");
  assert.deepEqual(await rows(`select show_company_logo, employment_type, work_arrangement, salary_label from jobs where id = '${discovery}'`),
    [{ show_company_logo: true, employment_type: "Full-time", work_arrangement: "Hybrid", salary_label: "PHP 30,000 per month" }]);
  await assert.rejects(run(draftDetails(companyOne, null)), { code: "42501" });
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261204000100_recruitment_workspaces.sql", "utf8"));
  const manage = (section) => `select admin_workspace('${section}', '', '', 1) as result`;
  const newDraft = (deadline) => `select save_recruitment_draft('${companyOne}',null,
    '{"title":"Recruitment role","location":"Manila","description":"Test","responsibilities":"Process documents","application_deadline":"${deadline}"}',
    array['Excel']) as id`;
  await as(3);
  await assert.rejects(run(newDraft("2099-01-01")), { code: "42501" });
  await assert.rejects(run(manage("applications")), { code: "42501" });
  await as(1);
  await assert.rejects(run(manage("dashboard")), { code: "42501" });
  await assert.rejects(run(`select admin_close_recruitment_job('${discovery}')`), { code: "42501" });
  await as(2);
  const [{ id: expired }] = await rows(newDraft("2000-01-01"));
  await assert.rejects(run(`select publish_job_draft('${expired}')`), { code: "22023" });
  const [{ id: recruitment }] = await rows(newDraft("2099-01-01"));
  await run(`select publish_job_draft('${recruitment}')`);
  assert.deepEqual(await rows(`select responsibilities from jobs where id='${recruitment}'`), [{ responsibilities: "Process documents" }]);
  await as(8);
  await assert.rejects(run(manage("users")), { code: "42501" });
  await run(`select submit_recruitment_application('${recruitment}','${companyOne}',true,true)`);
  await run(`select submit_recruitment_application('${discovery}','${companyOne}',true,false)`);
  await run("select save_applicant_details('Demo Applicant','Edited later','Manila',null,null)");
  await as(2);
  assert.deepEqual(await rows(`select shared_qualifications->>'headline' as headline, matched_skill_count from job_applications where job_id='${recruitment}'`),
    [{ headline: "Assistant", matched_skill_count: 1 }]);
  assert.deepEqual(await rows(`select shared_qualifications from job_applications where job_id='${discovery}'`), [{ shared_qualifications: null }]);
  await as(3);
  assert.deepEqual(await rows(`select shared_qualifications from job_applications where job_id='${recruitment}'`), []);
  await run(`reset role; update jobs set application_deadline = '2000-01-01' where id = '${discovery}'`);
  await as(8);
  assert.deepEqual(await rows(`select id from jobs where id = '${discovery}'`), []);
  await assert.rejects(run(`select apply_with_profile_resume('${discovery}','${companyOne}',true)`), { code: "22023" });
  await as(1, "aal2");
  const [{ result: monitoring }] = await rows(manage("applications"));
  assert.ok(monitoring.length >= 2);
  assert.ok(monitoring.every((row) => !("contact_email" in row) && !("shared_qualifications" in row) && !("applicant_id" in row)));
  for (const section of ["users", "applicants", "employers", "companies", "jobs"]) {
    assert.ok(Array.isArray((await rows(manage(section)))[0].result));
  }
  assert.ok((await rows(manage("dashboard")))[0].result.applications >= 2);
  await run(`select admin_close_recruitment_job('${recruitment}')`);
  await run("reset role; set role anon");
  assert.deepEqual(await rows(`select id from jobs where id='${recruitment}'`), []);
  console.log("PASS: Recruitment fields, deadline, application-scoped qualifications, company isolation and MFA monitoring/moderation");
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261204000200_recruitment_intelligence.sql", "utf8"));
  const pairs = JSON.parse(readFileSync("tests/employer/semantic-pairs.json", "utf8"));
  for (const [wanted, evidence, expected] of pairs) {
    const match = await db.query("select smarthire_private.recruitment_match($1,$2) as category", [wanted, evidence]);
    assert.equal(match.rows[0].category, expected, wanted + " / " + evidence);
  }
  await as(2);
  const [{ id: intelligence }] = await rows(`select save_recruitment_draft('${companyOne}', null,
    '{"title":"Reporting role","location":"Manila","description":"Reporting","education_requirements":"BS in IT",
      "experience_requirements":"2 years of Analyst","preferred_qualifications":"Python","required_qualifications":"Age under 30"}',
    array['Excel','Database querying']) as id`);
  await run(`select publish_job_draft('${intelligence}')`);
  const preview = `select my_job_compatibility(array['${intelligence}'::uuid]) as result`;
  await assert.rejects(run(preview), { code: "42501" });
  await as(8);
  await run(`insert into applicant_education (applicant_id,institution,credential,field_of_study,start_date,end_date)
     values ('${id(8)}','Fictional Institute','BS','IT','2018-01-01','2022-01-01');
    insert into applicant_experience (applicant_id,employer,job_title,start_date,end_date,description)
     values ('${id(8)}','Fictional Studio','Analyst','2022-01-01','2024-01-01','Built SQL reports')`);
  const [{ result: firstPreview }] = await rows(preview);
  const score = firstPreview[intelligence];
  assert.equal(score.score, 80);
  assert.equal(score.recommended, true);
  assert.equal(score.breakdown.length, 5);
  assert.deepEqual((await rows(preview))[0].result, firstPreview);
  await run(`select submit_scored_application('${intelligence}','${companyOne}',true,true)`);
  await assert.rejects(run(`select submit_scored_application('${intelligence}','${companyOne}',true,true)`), { code: "23505" });
  await run(`reset role; insert into auth.users(id,email,email_confirmed_at)
    values ('${id(9)}','ranking-tie@example.test',now());
    insert into storage.objects values ('applicant-resumes','${id(9)}/resume.pdf');`);
  await as(9);
  assert.equal((await rows(preview))[0].result[intelligence].score, 0);
  await run("select save_applicant_details('Tie Applicant','Assistant','Manila',null,null)");
  await run("select add_applicant_skills(array['Microsoft Excel'])");
  await run(`insert into applicant_education (applicant_id,institution,credential,field_of_study,start_date,end_date)
     values ('${id(9)}','Fictional Institute','BS','IT','2018-01-01','2022-01-01');
    insert into applicant_experience (applicant_id,employer,job_title,start_date,end_date,description)
     values ('${id(9)}','Fictional Studio','Analyst','2022-01-01','2024-01-01','Built SQL reports')`);
  await run(`select submit_scored_application('${intelligence}','${companyOne}',true,true)`);
  await as(2);
  await assert.rejects(run(`update job_applications set compatibility = '{"score":100}' where job_id='${intelligence}'`), { code: "42501" });
  assert.deepEqual(await rows(`select applicant_id, compatibility_score from job_applications where job_id='${intelligence}'
    order by compatibility_score desc nulls last, submitted_at, applicant_id`),
  [{ applicant_id: id(8), compatibility_score: 80 }, { applicant_id: id(9), compatibility_score: 80 }]);
  await as(8);
  await run("delete from applicant_experience");
  assert.equal((await rows(preview))[0].result[intelligence].recommended, false);
  await as(2);
  assert.deepEqual((await rows(`select compatibility from job_applications where job_id='${intelligence}'`))[0].compatibility, score);
  assert.deepEqual(await rows(`select compatibility from job_applications where job_id='${recruitment}'`), [{ compatibility: null }]);
  await as(3);
  assert.deepEqual(await rows(`select compatibility from job_applications where job_id='${intelligence}'`), []);
  await as(1, "aal2");
  assert.deepEqual(await rows(`select shared_qualifications, compatibility from job_applications where job_id='${intelligence}'`), []);
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261205000100_request_budgets_and_listing_order.sql", "utf8"));
  await run("reset role; set role anon");
  await assert.rejects(run("select public.consume_request_budget('resume-analysis')"), { code: "42501" });
  const consume = async (operation) => (await rows("select public.consume_request_budget('" + operation + "') as allowed"))[0].allowed;
  await as(8);
  await assert.rejects(run("select * from smarthire_private.request_budgets"), { code: "42501" });
  assert.equal(await consume("logo-upload"), null);
  for (let i = 0; i < 5; i++) assert.equal(await consume("resume-analysis"), true);
  assert.equal(await consume("resume-analysis"), false);
  assert.equal(await consume("resume-upload"), true);
  await as(9);
  assert.equal(await consume("resume-analysis"), true);
  await as(2);
  assert.equal(await consume("resume-analysis"), null);
  assert.equal(await consume("logo-upload"), true);
  await run("reset role; update smarthire_private.request_budgets set started_at = now() - interval '11 minutes'");
  await as(8);
  assert.equal(await consume("resume-analysis"), true);
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261205000200_automatic_resume_screening.sql", "utf8"));
  const version = "a".repeat(64);
  const lease = id(91);
  const versionedJobs = [id(92), id(93), id(94), id(95), id(96)];
  await run(`insert into public.jobs (id,company_id,title,location,description,required_skills,published_at,company_name)
    select job,'${companyOne}','Resume fixture','Manila','Fictional role',array['Database querying'],now(),'Fixture Company'
    from unnest(array[${versionedJobs.map((job) => `'${job}'::uuid`).join(",")}]) job;
    insert into public.applicant_details (applicant_id,headline,location) values ('${id(8)}','Analyst','Manila')
      on conflict (applicant_id) do update set headline='Analyst',location='Manila';
    insert into storage.objects values ('applicant-resumes','${id(8)}/applications/${version}.pdf');`);
  await as(8);
  await run("delete from public.applicant_education; delete from public.applicant_experience;");
  await assert.rejects(run(`select public.submit_scored_application('${versionedJobs[0]}','${companyOne}',true,true)`), { code: "42501" });
  const submitVersion = (job, screen, rank) => run(`select public.submit_resume_application('${job}','${companyOne}','${version}',true,${screen},${rank})`);
  await assert.rejects(submitVersion(versionedJobs[0], true, true), { code: "42702" });
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261206000100_fix_application_resume_version.sql", "utf8"));
  await as(8);
  await submitVersion(versionedJobs[0], true, true);
  await submitVersion(versionedJobs[1], true, false);
  await submitVersion(versionedJobs[2], false, true);
  await assert.rejects(run(`select public.submit_resume_application('${versionedJobs[3]}','${companyOne}','${version}',false,true,true)`), { code: "42501" });
  await assert.rejects(submitVersion(versionedJobs[0], true, true), { code: "23505" });
  const claim = `select public.claim_resume_screening('${id(8)}','${versionedJobs[0]}','${lease}') as result`;
  await assert.rejects(run(claim), { code: "42501" });
  await run("reset role; set role service_role");
  assert.equal((await rows(claim))[0].result.version, version);
  assert.equal((await rows(claim))[0].result, null);
  const extraction = JSON.stringify({ skills: [], education: [], experience: [{ job_title: "Analyst", description: "Built reports using SQL" }], certifications: [], projects: [] });
  await run(`select public.finish_resume_screening('${id(8)}','${version}','${lease}','${extraction}')`);
  await as(2);
  assert.deepEqual(await rows(`select screening_status, compatibility_score from public.job_applications where job_id in (${versionedJobs.slice(0, 3).map((id) => `'${id}'`).join(",")}) order by job_id`), [
    { screening_status: "completed", compatibility_score: 50 }, { screening_status: "completed", compatibility_score: null },
    { screening_status: "not_authorized", compatibility_score: null },
  ]);
  await as(3);
  assert.deepEqual(await rows(`select compatibility from public.job_applications where job_id='${versionedJobs[0]}'`), []);
  await as(8);
  await run(`select public.report_screening_correction('${versionedJobs[0]}','Corrected qualification');`);
  assert.equal((await rows(`select compatibility_score from public.job_applications where job_id='${versionedJobs[0]}'`))[0].compatibility_score, 50);
  await run(`select public.withdraw_resume_screening('${versionedJobs[0]}');`);
  assert.equal((await rows(`select compatibility from public.job_applications where job_id='${versionedJobs[0]}'`))[0].compatibility, null);
  await submitVersion(versionedJobs[3], true, true);
  await run("reset role; set role service_role");
  const secondLease = id(97);
  const nextClaim = `select public.claim_resume_screening('${id(8)}','${versionedJobs[3]}','${secondLease}') as result`;
  assert.deepEqual((await rows(nextClaim))[0].result.cached, JSON.parse(extraction));
  await run("reset role; update public.job_applications set screening_started_at = now() - interval '3 minutes' where screening_status = 'processing'");
  await as(8);
  await submitVersion(versionedJobs[4], true, true);
  await run("reset role; set role service_role");
  const recoveryLease = id(98);
  assert.deepEqual((await rows(`select public.claim_resume_screening('${id(8)}','${versionedJobs[4]}','${recoveryLease}') as result`))[0].result.cached, JSON.parse(extraction));
  await run(`select public.finish_resume_screening('${id(8)}','${version}','${secondLease}','${extraction}')`);
  await run(`select public.finish_resume_screening('${id(8)}','${version}','${recoveryLease}',null)`);
  await as(2);
  assert.deepEqual(await rows(`select screening_status, compatibility_score from public.job_applications where job_id='${versionedJobs[4]}'`),
    [{ screening_status: "failed", compatibility_score: null }]);
  await run(`reset role;
    insert into public.applicant_details (applicant_id,headline,location,no_work_experience) values ('${id(9)}','Analyst','Manila',true)
      on conflict (applicant_id) do update set headline='Analyst',location='Manila',no_work_experience=true;
    update public.applicant_details set no_work_experience=false where applicant_id='${id(8)}';`);
  const historicalApplications = "select job_id, applicant_id, status, compatibility from public.job_applications order by job_id, applicant_id";
  const beforeOnboardingMigration = await rows(historicalApplications);
  await run(readFileSync("supabase/migrations/20261205000300_mandatory_applicant_onboarding.sql", "utf8"));
  assert.deepEqual(await rows(historicalApplications), beforeOnboardingMigration);
  await as(9);
  assert.ok((await rows(`select applicant_onboarding_completed_at as completed from public.profiles where id='${id(9)}'`))[0].completed);
  await as(8);
  assert.equal((await rows(`select applicant_onboarding_completed_at as completed from public.profiles where id='${id(8)}'`))[0].completed, null);
  await assert.rejects(run(`update public.profiles set applicant_onboarding_completed_at=now() where id='${id(8)}'`), { code: "42501" });
  await assert.rejects(run(`select public.complete_applicant_onboarding('${id(8)}')`), { code: "42501" });
  await run("reset role; set role service_role");
  await assert.rejects(run(`select public.complete_applicant_onboarding('${id(8)}')`), { code: "22023" });
  await run(`reset role; delete from public.job_applications where job_id='${versionedJobs[3]}' and applicant_id='${id(8)}'`);
  await as(8);
  await assert.rejects(submitVersion(versionedJobs[3], false, false), { code: "42501" });
  await run("select public.mark_applicant_education_reviewed();");
  await run(`update public.applicant_details set no_work_experience=true where applicant_id='${id(8)}';`);
  await run("reset role; set role service_role");
  await run(`select public.complete_applicant_onboarding('${id(8)}')`);
  await as(8);
  await submitVersion(versionedJobs[3], false, false);
  assert.equal((await rows("select count(*)::int as count from public.applicant_education"))[0].count, 0);
  assert.ok((await rows(`select applicant_education_reviewed_at as reviewed from public.profiles where id='${id(8)}'`))[0].reviewed);
  console.log("PASS: Mandatory Applicant onboarding, existing account backfill, profile and application permission checks, optional education and no-experience completion");
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261205000400_employer_screening_workspace.sql", "utf8"));
  const rankQuery = `select * from public.employer_candidate_ranks('${intelligence}',array['${id(9)}'::uuid])`;
  const totalsQuery = `select public.employer_screening_totals('${companyOne}') as totals`;
  await as(2);
  assert.deepEqual(await rows(rankQuery), [{ applicant_id: id(9), rank: 2 }]);
  const [{ totals }] = await rows(totalsQuery);
  assert.ok(totals.total > 0 && totals.ranked >= 2 && totals.manual_review > 0);
  assert.equal(totals.pending, 0);
  for (const viewer of [3, 8, 1]) {
    await as(viewer, "aal2");
    assert.deepEqual(await rows(rankQuery), []);
    assert.equal((await rows(totalsQuery))[0].totals.total, 0);
  }
  await run("reset role; set role anon");
  await assert.rejects(run(rankQuery), { code: "42501" });
  console.log("PASS: Job-wide stable rank after candidate filtering, screening totals, and Employer scope restrictions");
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261205000500_screening_reliability.sql", "utf8"));
  await as(8);
  const queueToken = id(88);
  const queue = (token) => `select public.claim_queued_screening('${token}') as result`;
  await assert.rejects(run(queue(queueToken)), { code: "42501" });
  await run(`reset role; update public.job_applications set screening_status='pending' where job_id='${versionedJobs[4]}' and applicant_id='${id(8)}';
    update smarthire_private.resume_screenings set result=null,lease=null where applicant_id='${id(8)}';
    insert into storage.objects values ('applicant-resumes','${id(8)}/applications/${"b".repeat(64)}.pdf'); set role service_role;`);
  assert.equal((await rows(queue(queueToken)))[0].result.version, version);
  assert.equal((await rows(queue(id(89))))[0].result, null);
  const settle = (token, value, outcome, seconds = 0) => run(`select public.settle_queued_screening('${id(8)}','${version}','${token}',${value},'${outcome}',${seconds})`);
  assert.equal((await rows(`select public.reserve_screening_request('${id(8)}','${version}','${queueToken}') as result`))[0].result, "allowed");
  await settle(queueToken, "null", "provider_quota", 600);
  assert.equal((await rows(queue(id(89))))[0].result, null);
  await run(`reset role; update smarthire_private.resume_screenings set next_attempt_at=now()-interval '1 second'; set role service_role;`);
  assert.ok((await rows(queue(id(89))))[0].result);
  await run(`reset role; update smarthire_private.resume_screenings set lease_until=now()-interval '1 second'; set role service_role;`);
  assert.ok((await rows(queue(id(90))))[0].result);
  await settle(id(89), "null", "unavailable");
  await settle(id(90), `'${extraction}'`, "completed");
  assert.equal((await rows("select public.resume_cleanup_inventory() as inventory"))[0].inventory.unreferenced_versions, 1);
  await as(8);
  await run(`select public.report_screening_correction('${versionedJobs[4]}','The PDF lists Database querying');`);
  const revise = `select public.confirm_screening_skill('${versionedJobs[4]}','${id(8)}','Database querying','Verified in submitted PDF');`;
  await assert.rejects(run(revise), { code: "42501" });
  await as(3);
  await assert.rejects(run(revise), { code: "42501" });
  await as(2);
  await run(revise);
  assert.equal((await rows(`select compatibility_score from public.job_applications where job_id='${versionedJobs[4]}'`))[0].compatibility_score, 100);
  await assert.rejects(run(revise), { code: "22023" });
  await run("reset role");
  assert.equal((await rows("select original_score->>'score' as score from smarthire_private.screening_score_revisions"))[0].score, "50");
  await run(`update smarthire_private.resume_screenings set result=null, attempts=4 where applicant_id='${id(8)}';
    update public.job_applications set screening_status='pending',compatibility=null where job_id='${versionedJobs[4]}' and applicant_id='${id(8)}';
    set role service_role;`);
  assert.equal((await rows(queue(queueToken)))[0].result, null);
  await as(8);
  assert.deepEqual(await rows(`select screening_status,compatibility from public.job_applications where job_id='${versionedJobs[4]}'`),
    [{ screening_status: "failed", compatibility: null }]);
  console.log("PASS: Session-independent screening, quota backoff, stale lease fencing, cleanup inventory and authorized score revision");
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261206000200_employer_listing_management.sql", "utf8"));
  await run(readFileSync("supabase/migrations/20261206000300_hide_declined_candidates.sql", "utf8"));
  const editListing = `select public.edit_recruitment_listing('${versionedJobs[0]}',
    '{"title":"Updated listing","location":"Manila","description":"Updated description"}', array['SQL',' sql '])`;
  const deleteListing = (job) => run(`select public.delete_recruitment_listing('${job}')`);
  const hideCandidate = `select public.hide_declined_candidate('${versionedJobs[0]}','${id(8)}')`;
  await as(2);
  const [{ job: emptyJob }] = await rows(`select public.save_job_draft('${companyOne}',null,'Empty draft','Manila','Test draft',array['SQL']) as job`);
  await assert.rejects(run(hideCandidate), { code: "42501" });
  await run(`update public.job_applications set status='declined' where job_id='${versionedJobs[0]}' and applicant_id='${id(8)}'`);
  await as(3);
  await assert.rejects(run(editListing), { code: "42501" });
  await assert.rejects(deleteListing(emptyJob), { code: "42501" });
  await assert.rejects(run(hideCandidate), { code: "42501" });
  await as(2);
  await run(editListing);
  assert.deepEqual(await rows(`select title,required_skills from public.jobs where id='${versionedJobs[0]}'`),
    [{ title: "Updated listing", required_skills: ["sql"] }]);
  await assert.rejects(deleteListing(versionedJobs[0]), { code: "23503" });
  await deleteListing(emptyJob);
  assert.deepEqual(await rows(`select id from public.jobs where id='${emptyJob}'`), []);
  await run(hideCandidate);
  await run(hideCandidate);
  await run(`update public.job_applications set status='submitted' where job_id='${versionedJobs[0]}' and applicant_id='${id(8)}'`);
  await as(8);
  assert.deepEqual(await rows(`select status, employer_hidden_at is not null as hidden from public.job_applications where job_id='${versionedJobs[0]}'`),
    [{ status: "declined", hidden: true }]);
  console.log("PASS: Hiding a declined candidate preserves applicant history and keeps status stable");
  console.log("PASS: Company owners can edit listings and delete empty listings while applications remain protected");
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261206000400_reopen_employer_listing.sql", "utf8"));
  const reopen = `select public.reopen_job('${versionedJobs[0]}')`;
  await as(2);
  await run(`select public.close_job('${versionedJobs[0]}')`);
  await as(3);
  await assert.rejects(run(reopen), { code: "22023" });
  await run(`reset role; update public.jobs set application_deadline = current_date - 2 where id='${versionedJobs[0]}'`);
  await as(2);
  await assert.rejects(run(reopen), { code: "22023" });
  await run(`reset role; update public.jobs set application_deadline = null where id='${versionedJobs[0]}'`);
  await as(2);
  await run(reopen);
  assert.deepEqual(await rows(`select closed_at, employer_closed from public.jobs where id='${versionedJobs[0]}'`),
    [{ closed_at: null, employer_closed: false }]);
  assert.equal((await rows(`select status from public.job_applications where job_id='${versionedJobs[0]}'`))[0].status, "declined");
  await as(1, "aal2");
  await run(`select public.admin_close_recruitment_job('${versionedJobs[0]}')`);
  await as(2);
  await assert.rejects(run(reopen), { code: "22023" });
  console.log("PASS: Reopening preserves applications and respects deadline, ownership and admin closure");
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261206000500_delete_listing_with_applications.sql", "utf8"));
  const deleteWithApplications = `select public.delete_listing_with_applications('${versionedJobs[0]}')`;
  await as(3);
  await assert.rejects(run(deleteWithApplications), { code: "42501" });
  await as(2);
  await run(deleteWithApplications);
  assert.deepEqual(await rows(`select id from public.jobs where id='${versionedJobs[0]}'`), []);
  await as(8);
  assert.deepEqual(await rows(`select job_id from public.job_applications where job_id='${versionedJobs[0]}'`), []);
  assert.equal((await rows(`select count(*)::int as count from public.job_applications where job_id='${versionedJobs[1]}'`))[0].count, 1);
  console.log("PASS: Listing deletion removes its applications and preserves the applicant's other records");
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261206000600_allow_fifteen_job_skills.sql", "utf8"));
  await as(2);
  const skills = (count) => `array(select 'Skill ' || n from generate_series(1, ${count}) n)`;
  const saveWithSkills = (count) => `select public.save_recruitment_draft('${companyOne}',null,
    '{"title":"Skills limit fixture","location":"Manila","description":"Test listing"}', ${skills(count)}) as id`;
  assert.ok((await rows(saveWithSkills(1)))[0].id);
  const [{ id: fifteenSkillsJob }] = await rows(saveWithSkills(15));
  await assert.rejects(run(saveWithSkills(0)), { code: "22023" });
  await assert.rejects(run(saveWithSkills(16)), { code: "22023" });
  await run(`select public.publish_job_draft('${fifteenSkillsJob}')`);
  const editWithSkills = (count) => `select public.edit_recruitment_listing('${fifteenSkillsJob}',
    '{"title":"Updated skills limit fixture","location":"Manila","description":"Test listing"}', ${skills(count)})`;
  await run(editWithSkills(15));
  await assert.rejects(run(editWithSkills(16)), { code: "22023" });
  assert.equal((await rows(`select cardinality(required_skills) as count from public.jobs where id='${fifteenSkillsJob}'`))[0].count, 15);
  console.log("PASS: Draft creation and listing edits accept 1–15 skills");
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261206000700_evidence_based_recruitment_scoring.sql", "utf8"));
  for (const [wanted, evidence, category] of pairs) {
    const [{ actual }] = (await db.query("select smarthire_private.recruitment_v2_match($1,$2,'skill') as actual", [wanted, evidence])).rows;
    assert.equal(actual, category, `${wanted} / ${evidence}`);
  }
  const scoreResume = async (scoringJob, evidence) => (await db.query(
    "select smarthire_private.score_resume_requirements(jsonb_populate_record(null::public.jobs,$1::jsonb),$2::jsonb,'2026-12-06') as result",
    [JSON.stringify(scoringJob), JSON.stringify(evidence)]
  )).rows[0].result;
  const scoringJob = {
    required_skills: ["JavaScript", "PostgreSQL", "Node.js", "Java"],
    required_qualifications: "Knowledge of JS, Postgres and NodeJS. Teamwork and SQL.",
    preferred_qualifications: "JavaScript; Docker or Podman; Age under 30",
    education_requirements: "Currently pursuing or holding a bachelor's degree in Information Technology, Computer Science, or a related field.",
    experience_requirements: "No professional experience is required. Fresh graduates are welcome. Academic projects are accepted.",
  };
  const resume = {
    skills: [{ name: "JavaScript", evidence: "Skills: JavaScript" }, { name: "Postgres", evidence: "Coursework: Postgres" },
      { name: "Photoshop", evidence: "Skills: Photoshop" }],
    education: [{ credential: "BSIT", status: "in_progress", evidence: "Currently pursuing BSIT" }],
    experience: [],
    certifications: [{ name: "Structured Query Language", evidence: "Structured Query Language certificate" }],
    projects: [{ name: "Capstone", skills: ["NodeJS"], description: "Collaborated with a team to build the backend.",
      evidence: "Collaborated with a team on a NodeJS capstone backend." }],
  };
  const improved = await scoreResume(scoringJob, resume);
  assert.equal(improved.version, "concept-v2-resume");
  assert.deepEqual(improved.breakdown.map((item) => [item.requirement, item.kind, item.category]), [
    ["Java", "skill", "missing"], ["JavaScript", "skill", "exact"], ["Node.js", "skill", "equivalent"],
    ["PostgreSQL", "skill", "equivalent"], ["SQL", "required", "equivalent"], ["Teamwork", "required", "related"],
    [scoringJob.education_requirements.slice(0, -1).replace(/^Currently pursuing or holding a /, ""), "education", "equivalent"],
    ["Docker or Podman", "preferred", "missing"],
  ]);
  assert.equal(improved.breakdown.find((item) => item.requirement === "Node.js").evidenceExcerpt, resume.projects[0].evidence);
  assert.equal(improved.score, Math.round((4 + 4 + 4 + 4 + 2 + 3) / (6 * 4 + 3 + 1) * 100));
  assert.equal(improved.recommended, false);
  const dated = {
    ...resume, education: [{ credential: "BS Information Technology", evidence: "BS Information Technology" }],
    experience: [{ job_title: "Backend developer", start_date: "2022-01-01", description: "Developed REST APIs.",
      skills: ["TypeScript"], evidence: "Backend developer; developed REST APIs using TypeScript." }],
  };
  const workMatch = await scoreResume({ required_skills: ["TS"], education_requirements: "Bachelor of Science in Information Technology",
    experience_requirements: "2 years of backend developer" }, dated);
  assert.deepEqual(workMatch.breakdown.map(({ category }) => category), ["equivalent", "equivalent", "missing"]);
  const projectMatch = await scoreResume({ required_skills: [], experience_requirements: "Experience with backend development. Academic projects are accepted." }, resume);
  assert.equal(projectMatch.breakdown[0].category, "related", "a hands-on capstone supplies related experience when projects are accepted");
  const graduateMatch = await scoreResume({ required_skills: ["JavaScript"], description: "Fresh graduates are encouraged to apply.",
    experience_requirements: "2 years of professional experience." }, resume);
  assert.deepEqual(graduateMatch.breakdown.map(({ requirement, category }) => [requirement, category]), [["JavaScript", "exact"]]);
  const aspiring = await scoreResume({ required_skills: ["Backend development"] },
    { projects: [{ name: "Plans", description: "I want to build backend APIs.", evidence: "I want to build backend APIs." }] });
  assert.equal(aspiring.breakdown[0].category, "missing");
  const [{ profile }] = (await db.query("select smarthire_private.recruitment_score(jsonb_populate_record(null::public.jobs,$1::jsonb),$2,'2026-12-06') as profile",
    [JSON.stringify(scoringJob), id(8)])).rows;
  assert.equal(profile.version, "concept-v2");
  assert.deepEqual(profile.breakdown.map(({ requirement, weight }) => [requirement, weight]),
    improved.breakdown.map(({ requirement, weight }) => [requirement, weight]));
  await as(8);
  await assert.rejects(db.query("select smarthire_private.recruitment_v2_match('SQL','SQL','skill')"), { code: "42501" });
  const scoreVersion = "c".repeat(64);
  const scoreLease = id(88);
  await run(`reset role; insert into storage.objects (bucket_id, name) values ('applicant-resumes','${id(8)}/applications/${scoreVersion}.pdf')`);
  await as(2);
  const [{ target: newScoringJob }] = (await db.query(
    "select public.save_recruitment_draft($1,null,$2,$3) as target",
    [companyOne, { ...scoringJob, title: "Evidence scoring", location: "Manila", description: "Development role" }, scoringJob.required_skills]
  )).rows;
  await run(`select public.publish_job_draft('${newScoringJob}')`);
  await as(8);
  await run(`select public.submit_resume_application('${newScoringJob}','${companyOne}','${scoreVersion}',true,true,true)`);
  await run("reset role; set role service_role");
  assert.equal((await rows(`select public.claim_queued_screening('${scoreLease}','${newScoringJob}','${id(8)}') as result`))[0].result.version, scoreVersion);
  await db.query("select public.settle_queued_screening($1,$2,$3,$4,'completed',0)", [id(8), scoreVersion, scoreLease, resume]);
  await as(2);
  assert.deepEqual(await rows(`select compatibility_score, screening_status from public.job_applications where job_id='${newScoringJob}'`),
    [{ compatibility_score: improved.score, screening_status: "completed" }]);
  assert.deepEqual(await rows(`select * from public.employer_candidate_ranks('${newScoringJob}',array['${id(8)}'::uuid])`),
    [{ applicant_id: id(8), rank: 1 }]);
  console.log(`PASS: ${pairs.length} semantic regressions plus compound requirements, deduplication, degree aliases, projects, evidence, weights and source parity`);
  await run("reset role");
  await run(readFileSync("supabase/migrations/20261206000800_interview_and_hiring.sql", "utf8"));
  const transition = (stage, expected = null, date = null, details = null, notes = null) => db.query(
    "select public.advance_application_hiring($1,$2,$3,$4,$5,$6,$7)",
    [newScoringJob, id(8), stage, date, details, notes, expected]);
  const history = async () => (await db.query("select public.application_hiring_history($1,$2) as events",
    [newScoringJob, id(8)])).rows[0].events;
  const futureInterview = "2099-01-01T06:00:00Z";
  await as(2);
  await assert.rejects(transition("hired"), { code: "22023" });
  await run(`update job_applications set status='shortlisted' where job_id='${newScoringJob}'`);
  await transition("interview_invited", null, futureInterview, "Office interview");
  const firstInvite = (await history())[0].id;
  await as(3);
  await assert.rejects(history(), { code: "42501" });
  await assert.rejects(transition("declined", firstInvite), { code: "42501" });
  await as(8);
  await assert.rejects(transition("hired", firstInvite), { code: "22023" });
  await transition("interview_reschedule", firstInvite, null, "Available next week");
  const requestEvent = (await history())[0].id;
  await as(2);
  await transition("interview_invited", requestEvent, futureInterview, "Updated office interview");
  const updatedInvite = (await history())[0].id;
  await as(8);
  await assert.rejects(transition("interview_confirmed", firstInvite), { code: "22023" });
  await transition("interview_confirmed", updatedInvite);
  const confirmed = (await history())[0].id;
  await as(2);
  await assert.rejects(transition("interview_completed", confirmed, null, null, "Private notes"), { code: "22023" });
  await run(`reset role; update smarthire_private.hiring_events set interview_at=now()-interval '1 hour' where id=${updatedInvite}`);
  await as(2);
  await transition("interview_completed", confirmed, null, null, "Private notes");
  assert.equal((await history())[0].private_notes, "Private notes");
  await transition("offer_sent", (await history())[0].id, null, "Written offer");
  const offer = (await history())[0].id;
  await assert.rejects(transition("hired", offer), { code: "22023" });
  await as(8);
  assert.equal((await history()).some((event) => "private_notes" in event), false);
  await transition("offer_accepted", offer);
  const accepted = (await history())[0].id;
  await as(2);
  assert.deepEqual(await rows(`update job_applications set status='declined' where job_id='${newScoringJob}' returning status`), []);
  await transition("hired", accepted);
  assert.equal((await history())[0].stage, "hired");
  console.log("PASS: Hiring workflow, stale responses, company scope, private notes and applicant acceptance before hiring");
  console.log("PASS: Versioned application screening, exclusive claims, PDF-derived matching, consent separation, withdrawal and company isolation");
  console.log("PASS: Private request counters, account isolation, role restrictions, and quota expiry");
  console.log(`PASS: ${pairs.length}/${pairs.length} semantic labels, scoring, recommendations, privacy and immutable application evidence`);
  console.log("PASS: Listing metadata constraints, legacy defaults, draft ownership and opted-in public logo flag");
  console.log("PASS: Profile-resume consent and scope, legacy application privacy, duplicate prevention and skill equivalents");
  console.log("PASS: Self-enrollment, preserved archives, approval-free jobs, MFA administration, and suspension isolation");
  console.log("PASS: Employer request isolation, Admin MFA, approved role changes, one-company ownership, company isolation, and private logo policies");
  console.log("PASS: Company onboarding, private evidence isolation, MFA decisions, rejection, resubmission, and publication gate");
  console.log("PASS: Verified job publication, public listing, consent, application isolation, skill matching, shortlisting, and closure");
} catch (error) {
  console.error(error.message, error.code ?? "", error.query ?? "");
  process.exitCode = 1;
} finally {
  await db.close();
}
