import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import { createAuthMock, emailFor } from "../auth/mock-supabase.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve("playwright-core", {
  paths: [process.env.SMARTHIRE_TEST_TOOLS ?? process.cwd()],
}));
const axe = process.env.SMARTHIRE_TEST_AXE === "1" ? require(require.resolve("axe-core", {
  paths: [process.env.SMARTHIRE_TEST_TOOLS ?? process.cwd()],
})) : null;
const widths = [320, 360, 375, 390, 412, 430, 768, 1024, 1280, 1440, 1920];
const screenshots = mkdtempSync(join(tmpdir(), "smarthire-responsive-"));
let pendingJobResponse;
let pendingScreeningWrite;
let releaseScreening;
const mock = createAuthMock({
  beforeRequest: (url) => {
    if (url.pathname === "/rest/v1/jobs") return pendingJobResponse;
    if (url.pathname === "/rest/v1/rpc/settle_queued_screening") return pendingScreeningWrite;
  },
});
mock.server.listen(0, "127.0.0.1");
await once(mock.server, "listening");
const api = `http://127.0.0.1:${mock.server.address().port}`;
const reservation = createServer();
reservation.listen(0, "127.0.0.1");
await once(reservation, "listening");
const port = reservation.address().port;
const base = `http://127.0.0.1:${port}`;
await new Promise((resolve) => reservation.close(resolve));
const worker = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
  env: {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: api,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_mock",
    SUPABASE_RESUME_STORAGE_KEY: "sb_secret_mock",
    AUTH_RECOVERY_SECRET: "mock-only-recovery-secret-32-characters",
    GEMINI_API_KEY: "gemini_fixture_key",
    GEMINI_MODEL: "gemini-fixture",
    SMARTHIRE_FICTIONAL_SCREENING: "0",
    SMARTHIRE_RESUME_SCREENING: "1",
    NODE_OPTIONS: [process.env.NODE_OPTIONS, "--import=" + new URL("../auth/mock-gemini.mjs", import.meta.url)].filter(Boolean).join(" "),
    NEXT_TELEMETRY_DISABLED: "1",
    APP_ORIGIN: base,
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let logs = "";
worker.stdout.on("data", (chunk) => { logs += chunk; });
worker.stderr.on("data", (chunk) => { logs += chunk; });

async function checkLayout(page, label) {
  const problems = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const issues = [];
    if (document.documentElement.scrollWidth > width + 1) issues.push(`page width ${document.documentElement.scrollWidth} > ${width}`);
    const visible = (element) => {
      const closed = element.closest("details:not([open])");
      if (closed && element.closest("summary")?.parentElement !== closed) return false;
      return element.getClientRects().length > 0 && !element.closest(".sr-only,[aria-hidden='true']")
        && getComputedStyle(element).visibility !== "hidden";
    };
    const modal = document.querySelector("dialog:modal");
    const items = [...document.querySelectorAll("main :is(h1,h2,h3,p,button,summary,a,input,select,textarea,progress), header :is(button,a), footer a")]
      .filter((element) => visible(element) && (!modal || modal.contains(element)));
    const labelOf = (el) => el.getAttribute("aria-label") ?? (el.textContent?.trim().slice(0, 46) || el.tagName);
    for (const element of items) {
      const { left, right, width: size } = element.getBoundingClientRect();
      if (size > 1 && (left < -1 || right > width + 1)) issues.push(`out of bounds: ${labelOf(element)}`);
      if (element.matches("button,summary") && element.clientWidth && element.scrollWidth > element.clientWidth + 2) {
        issues.push(`clipped control: ${labelOf(element)}`);
      }
    }
    const controls = items.filter((element) => element.matches("button,a,input,select,textarea,summary")
      && !element.closest(".auth-password,.auth-code-entry"));
    for (let i = 0; i < controls.length; i++) {
      const first = controls[i];
      const a = first.getBoundingClientRect();
      for (const second of controls.slice(i + 1)) {
        if (first.contains(second) || second.contains(first)) continue;
        const b = second.getBoundingClientRect();
        // Ignore sticky header overlap with content at another scroll position.
        if (first.closest("header.site-header") !== second.closest("header.site-header")) continue;
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4
          && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) {
          issues.push(`overlap: ${labelOf(first)} / ${labelOf(second)}`);
        }
      }
    }
    return [...new Set(issues)].slice(0, 8);
  });
  assert.deepEqual(problems, [], label);
}

let browser;
try {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Next.js startup timed out")), 60000);
    worker.once("exit", (code) => { clearTimeout(timeout); reject(new Error(`Next.js exited: ${code}`)); });
    worker.stdout.on("data", () => {
      if (logs.includes("Ready in")) { clearTimeout(timeout); resolve(); }
    });
  });
  browser = await chromium.launch({ channel: process.env.SMARTHIRE_BROWSER ?? "chrome" });

  async function newPage(account, aal) {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    if (account) {
      const session = mock.createSession(account, undefined, aal);
      await context.addCookies([{
        name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
        url: base, sameSite: "Lax",
      }]);
    }
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(60000);
    page.setDefaultTimeout(20000);
    return page;
  }

  const guest = await newPage();
  const applicantRecord = mock.account("responsive-applicant");
  applicantRecord.profile.display_name = "Sample Applicant";
  applicantRecord.details = { headline: "Junior developer", location: "Manila" };
  applicantRecord.entries.education = [{ id: randomUUID(), institution: "Sample institution", credential: "BS IT", start_date: "2025-01-01" }];
  applicantRecord.details.no_work_experience = true;
  applicantRecord.entries.skills = [{ id: randomUUID(), name: "Technical Writing" }];
  const applicant = await newPage(applicantRecord);
  const onboardingRecord = mock.account("responsive-onboarding", "applicant", "active", true, false);
  onboardingRecord.profile.display_name = "Fictional Setup Applicant";
  onboardingRecord.profile.applicant_education_reviewed_at = new Date().toISOString();
  onboardingRecord.details = { headline: "Junior analyst", location: "Manila", no_work_experience: true };
  onboardingRecord.entries.skills = [{ id: randomUUID(), name: "Technical Writing" }];
  const onboarding = await newPage(onboardingRecord);
  const onboardingWithHistory = mock.account("responsive-onboarding-history", "applicant", "active", true, false);
  onboardingWithHistory.profile.display_name = "Fictional Experienced Applicant";
  onboardingWithHistory.details = { headline: "Reporting analyst", location: "Manila" };
  onboardingWithHistory.entries.skills = [{ id: randomUUID(), name: "Technical Writing" }];
  onboardingWithHistory.entries.education = [{ id: randomUUID(), institution: "Fictional College", credential: "Diploma", field_of_study: "Information Technology", start_date: "2022-08-01", end_date: "2024-05-31" }];
  onboardingWithHistory.entries.experience = [{ id: randomUUID(), employer: "Fictional Workshop", job_title: "Reporting intern", description: "Prepared weekly inventory reports and presented findings to the operations team.", start_date: "2024-06-01", end_date: null }];
  const onboardingHistory = await newPage(onboardingWithHistory);
  const pdf = await PDFDocument.create();
  const fictionalPage = pdf.addPage();
  fictionalPage.drawText("Fictional Resume - Workshop Demo", { x: 40, y: 750 });
  fictionalPage.drawText("Communication: explained order changes to a fictional workshop team.", { x: 40, y: 710 });
  mock.resumes.set(applicantRecord.user.id + "/resume.pdf", Buffer.from(await pdf.save()));
  mock.resumes.set(onboardingRecord.user.id + "/resume.pdf", mock.resumes.get(applicantRecord.user.id + "/resume.pdf"));
  mock.resumes.set(onboardingWithHistory.user.id + "/resume.pdf", mock.resumes.get(applicantRecord.user.id + "/resume.pdf"));
  if (process.env.VERCEL === "1") {
    const oversized = await applicant.request.post(base + "/applicant/resume", {
      headers: { origin: base, "content-type": "application/pdf" }, data: Buffer.alloc(4 * 1024 * 1024 + 1),
    });
    assert.equal(oversized.status(), 413);
    assert.equal((await oversized.json()).error, "Use a PDF up to 4 MiB.");
    const download = await applicant.request.get(base + "/applicant/resume");
    assert.equal(download.status(), 200);
    assert.deepEqual(await download.body(), mock.resumes.get(applicantRecord.user.id + "/resume.pdf"));
    console.log("PASS: Vercel resume upload limit and streamed private download");
  }
  const validResume = mock.resumes.get(applicantRecord.user.id + "/resume.pdf");
  const employerRecord = mock.accounts.get(emailFor("employer"));
  employerRecord.company = { id: randomUUID(), owner_profile_id: employerRecord.user.id, name: "Sample Company",
    industry: "Professional services", description: "A local employer.", company_size: "1–10", company_type: "Sole proprietorship",
    identity_version: 1, business_address: "24 Elm Street", city: "Manila", province: "Metro Manila",
    contact_email: "contact@example.test", contact_phone: "0212345678", website: null, social_url: null };
  employerRecord.representative = { full_name: "Sample Representative", designation: "Manager",
    business_email: "manager@example.test", contact_number: "0212345678" };
  const employer = await newPage(employerRecord);
  const sampleJob = { id: randomUUID(), company_id: employerRecord.company.id, company_name: "Sample Company",
    title: "Fictional Workshop Assistant", location: "Manila, Philippines", description: "Prepare fictional customer orders.",
    required_skills: ["communication", "spreadsheet reporting"], published_at: new Date().toISOString(), closed_at: null,
    employment_type: "Full-time", work_arrangement: "Hybrid", salary_label: "PHP 30,000 per month", show_company_logo: false };
  mock.jobs.push(sampleJob);
  const editableListing = { ...sampleJob, id: randomUUID(), title: "Fixture listing to manage" };
  mock.jobs.push(editableListing);
  const sampleDraft = { ...sampleJob, id: randomUUID(), title: "Private workshop draft", published_at: null };
  mock.jobs.push(sampleDraft);
  mock.applications.push({ job_id: sampleJob.id, applicant_id: randomUUID(), applicant_name: "Fictional Demo Candidate",
    job_title: sampleJob.title, company_name: sampleJob.company_name, contact_email: "candidate@example.test", share_profile_resume: false,
    matched_skills: ["communication"], required_skill_count: 2, submitted_at: "2026-12-03T00:00:00Z", status: "shortlisted",
    shared_qualifications: { headline: "Workshop trainee", skills: ["Communication"], education: [], experience: [] },
    compatibility: { version: "concept-v1", score: 100, recommended: true, breakdown: sampleJob.required_skills.map((requirement) => ({
      requirement, kind: "skill", weight: 4, credit: 1, source: "skill", category: "exact",
    })) } });
  mock.applications.push({ ...mock.applications.at(-1), applicant_id: randomUUID(), applicant_name: "Unmatched Fixture",
    matched_skills: [], status: "submitted", shared_qualifications: null, compatibility: null });
  const employerSetup = await newPage(mock.account("responsive-employer-setup", "employer"));
  mock.verifications.push({ id: randomUUID(), company_id: employerRecord.company.id, company_name: employerRecord.company.name,
    company_type: "Sole proprietorship", identity_version: 1, registration_type: "DTI",
    registration_number: "2026-" + "1".repeat(60), has_permit: true, status: "pending" });
  const adminRecord = mock.accounts.get(emailFor("admin"));
  adminRecord.user.factors = [{ id: randomUUID(), factor_type: "totp", status: "verified" }];
  const adminMfa = await newPage(adminRecord);
  const adminSetup = await newPage(mock.account("responsive-admin-setup", "admin"));
  const admin = await newPage(adminRecord, "aal2");
  mock.employerRequests.push({ id: randomUUID(), company_name: "Sample Small Business with a Long Company Name",
    applicant_id: applicantRecord.user.id, profiles: applicantRecord.profile, status: "pending" });
  const otp = await newPage();
  await otp.context().addCookies([{
    name: "smarthire-signup", value: encodeURIComponent(JSON.stringify({ email: "sample-long-address-for-testing@example.test", resendAt: Date.now() })),
    url: base, sameSite: "Lax",
  }]);
  const recovery = await newPage();
  const recoveryResponse = await fetch(`${api}/auth/v1/recover?redirect_to=${encodeURIComponent(base + "/auth/confirm")}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: emailFor("responsive-applicant") }),
  });
  assert.equal(recoveryResponse.ok, true);
  await recovery.goto(mock.recoveryEmails.get(emailFor("responsive-applicant")));
  await recovery.getByRole("button", { name: "Continue", exact: true }).click();
  await recovery.waitForURL((url) => url.pathname === "/reset-password");
  const adminRecovery = await newPage();
  const adminRecoveryEmail = emailFor("recovery-admin");
  const adminRecoveryResponse = await fetch(`${api}/auth/v1/recover?redirect_to=${encodeURIComponent(base + "/auth/confirm")}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: adminRecoveryEmail }),
  });
  assert.equal(adminRecoveryResponse.ok, true);
  await adminRecovery.goto(mock.recoveryEmails.get(adminRecoveryEmail));
  await adminRecovery.getByRole("button", { name: "Continue", exact: true }).click();
  await adminRecovery.waitForURL((url) => url.pathname === "/reset-password");
  await adminRecovery.getByLabel("Authenticator code").waitFor();

  async function open(page, path, expected) {
    await page.goto(base + path, { waitUntil: "load" });
    await page.getByRole("heading", { name: expected, exact: true }).waitFor();
  }

  const screens = [
    [guest, "/", "Find your next job in the Philippines", "landing", [375, 1440]],
    [guest, "/missing-page", "This page could not be found.", "not-found", [390, 1440]],
    [guest, "/jobs", "Find jobs", "jobs", [390, 1440]],
    [guest, "/jobs?q=Workshop", "Find jobs", "job-results-navigation", [390, 1440]],
    [guest, "/jobs/" + sampleJob.id, sampleJob.title, "job-detail", [320, 1440]],
    [applicant, "/jobs/" + sampleJob.id, sampleJob.title, "job-application", [320]],
    [guest, "/login", "Sign in", "login", [390, 1440]],
    [guest, "/login", "Sign in", "login-invalid-password", []],
    [guest, "/login?status=google-error", "Sign in", "login-notice", []],
    [guest, "/signup", "Create an applicant account", "signup", [390, 1440]],
    [guest, "/signup", "Create an applicant account", "signup-invalid-password", []],
    [guest, "/signup", "Create an applicant account", "signup-duplicate-email", []],
    [guest, "/employer-registration", "Employer registration", "employer-registration", []],
    [guest, "/employer-registration", "Employer registration", "employer-invalid-password", []],
    [guest, "/employer-registration", "Employer registration", "employer-duplicate-email", []],
    [guest, "/employer-registration?mode=sign-in", "Sign in for Employer access", "employer-sign-in", []],
    [guest, "/forgot-password", "Reset your password", "forgot-password", []],
    [guest, "/auth/confirm?type=recovery&token_hash=fixture", "Continue to password reset", "recovery-confirm", []],
    [guest, "/auth/confirm", "This link is invalid or expired", "invalid-recovery", []],
    [recovery, "/reset-password", "Choose a new password", "reset-password", [360]],
    [adminRecovery, "/reset-password", "Choose a new password", "admin-reset-password", [320, 390, 1440]],
    [otp, "/verify-email", "Verify your email", "otp", [320]],
    [onboarding, "/onboarding#personal", "Set up your Applicant profile", "onboarding-personal", [390, 1440]],
    [onboarding, "/onboarding#education", "Set up your Applicant profile", "onboarding-education", []],
    [onboarding, "/onboarding#skills", "Set up your Applicant profile", "onboarding-skills", []],
    [onboarding, "/onboarding#experience", "Set up your Applicant profile", "onboarding-experience", []],
    [onboarding, "/onboarding#resume", "Set up your Applicant profile", "onboarding-resume", [390]],
    [onboarding, "/onboarding#review", "Set up your Applicant profile", "onboarding-review", [390, 1440]],
    [onboardingHistory, "/onboarding#review", "Set up your Applicant profile", "onboarding-review-history", [1440]],
    [applicant, "/applicant", "Applicant dashboard", "applicant-home", [390, 1440]],
    [applicant, "/applicant/profile#personal", "My profile", "applicant-personal", [390]],
    [applicant, "/applicant/profile#education", "Education", "applicant-education", []],
    [applicant, "/applicant/profile#experience", "Work experience", "applicant-experience", []],
    [applicant, "/applicant/profile#skills", "Skills", "applicant-skills", []],
    [applicant, "/applicant/profile/setup", "Guided profile setup", "applicant-setup", []],
    [applicant, "/applicant/profile#resume", "My profile", "applicant-resume", [390]],
    [applicant, "/applicant/settings", "Account settings", "applicant-settings", []],
    [applicant, "/employer-registration", "Employer access", "employer-request", []],
    [applicant, "/applicant/applications", "My applications", "applications", [390]],
    [employer, "/employer?step=information", "Company information", "employer", [768]],
    [employer, "/employer/jobs", "Manage jobs", "employer-jobs", [320]],
    [employer, "/employer?step=contact", "Location and contact details", "company-contact", [390]],
    [employer, "/employer?step=representative", "Employer representative", "company-representative", [768]],
    [employerSetup, "/employer/company/edit", "Company setup", "company-onboarding", []],
    [employer, "/employer", "Employer Dashboard", "employer-overview", [390, 1440]],
    [employer, "/employer/company", "Company profile", "company-profile", []],
    [employer, "/employer/jobs/new", "Post a job", "job-editor", [390]],
    [employer, "/employer/jobs/" + sampleDraft.id + "/edit", "Edit job draft", "job-edit", []],
    [employer, "/employer/jobs/" + editableListing.id + "/edit", "Edit job listing", "published-job-edit", []],
    [employer, "/employer/jobs/" + sampleDraft.id + "/preview", "Draft preview", "job-preview", []],
    [employer, "/employer/jobs/" + sampleJob.id + "/candidates", "Candidates for " + sampleJob.title, "ranked-candidates", [390, 1440]],
    [employer, "/employer/jobs/" + sampleJob.id + "/candidates/" + mock.applications[0].applicant_id,
      "Candidate review", "candidate-review", [390, 1440]],
    [employer, "/employer/shortlisted", "Shortlisted candidates", "shortlist", [390, 1440]],
    [employer, "/employer/shortlisted/" + sampleJob.id + "/" + mock.applications[0].applicant_id,
      "Shortlisted candidate review", "shortlist-review", []],
    [employer, "/employer/hiring-records", "Hiring records", "hiring-records-empty", []],
    [employer, "/employer/settings", "Account settings", "employer-settings", []],
    [admin, "/admin", "Admin Dashboard", "admin", [360, 1440]],
    [admin, "/admin/users", "User Management", "admin-users", [390, 1440]],
    [admin, "/admin/applicants", "Applicant Management", "admin-applicants", [390, 1440]],
    [admin, "/admin/employers", "Employer Management", "admin-employers", [390, 1440]],
    [admin, "/admin/companies", "Company Management", "admin-companies", [390, 1440]],
    [admin, "/admin/jobs", "Job Management", "admin-jobs", [390, 1440]],
    [admin, "/admin/applications", "Application Monitoring", "admin-applications", [390, 1440]],
    [admin, "/admin/settings", "Account settings", "admin-settings", []],
    [adminMfa, "/admin", "Verify your authenticator", "mfa", [320]],
    [adminSetup, "/admin", "Verify your authenticator", "mfa-setup", [360]],
  ];

  let checks = 0;
  for (const [page, path, heading, name, shots] of screens) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, path, heading);
    if (name.startsWith("onboarding-")) await page.locator(`#${path.split("#")[1]}`).waitFor();
    if (name === "onboarding-review-history") {
      const review = page.locator("#review");
      await review.getByText("2022-08-01 to 2024-05-31", { exact: true }).waitFor();
      await review.getByText(/Prepared weekly inventory reports/).waitFor();
    }
    if (name === "login" || name === "employer-sign-in") {
      const links = page.getByRole("navigation", { name: "Account navigation" }).getByRole("link");
      const applicantSignIn = name === "login";
      assert.deepEqual(await links.allTextContents(), [
        "Find jobs", applicantSignIn ? "Sign in as an employer" : "Sign in as an applicant",
      ]);
      assert.equal(await links.last().getAttribute("href"), applicantSignIn ? "/employer-registration?mode=sign-in" : "/login");
      assert.deepEqual(await page.locator("main form button[type=submit]").allTextContents(),
        ["Continue with Google", "Sign in"]);
      assert.equal(await page.getByRole("link", { name: "Forgot password?" }).getAttribute("href"), "/forgot-password");
      assert.equal(await page.getByRole("link", { name: "Create an account" }).getAttribute("href"),
        applicantSignIn ? "/signup" : "/employer-registration");
    }
    if (name === "jobs") {
      const loadingPage = await newPage();
      const gate = Promise.withResolvers();
      pendingJobResponse = gate.promise;
      try {
        await loadingPage.goto(base + "/jobs", { waitUntil: "commit" });
        const skeleton = loadingPage.locator("[data-page-skeleton]");
        await skeleton.locator(".skeleton-shape").first().waitFor();
        await skeleton.getByRole("status").waitFor({ state: "attached" });
        assert.equal(await skeleton.getByRole("status").getAttribute("class"), "sr-only");
        assert.equal(await skeleton.locator(".skeleton-shape").first().evaluate((el) => getComputedStyle(el).animationName), "none");
        for (const width of widths) {
          await loadingPage.setViewportSize({ width, height: 850 });
          await checkLayout(loadingPage, `job skeleton at ${width}px`);
        }
        gate.resolve();
        await loadingPage.getByRole("heading", { name: "Find jobs" }).waitFor();
        await skeleton.waitFor({ state: "detached" });
      } finally {
        gate.resolve();
        pendingJobResponse = undefined;
        await loadingPage.context().close();
      }
    }
    if (name !== "landing") assert.ok(await page.locator("main .workspace-hero").count(), `${name} uses the shared page banner`);
    if (name === "job-detail") {
      const company = page.locator("main .workspace-hero p");
      assert.equal(await company.evaluate((element) => getComputedStyle(element).color), "rgb(255, 255, 255)");
      const structured = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
      assert.equal(structured["@type"], "JobPosting");
      assert.equal(structured.jobLocation.address.addressCountry, "PH");
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), base + "/jobs/" + sampleJob.id);
    }
    if (name === "login") {
      const response = await page.request.get(base + "/login");
      assert.match(response.headers()["x-robots-tag"] ?? "", /noindex/);
      assert.equal(response.headers()["x-frame-options"], "DENY");
    }
    if (name === "jobs") {
      const robots = await page.request.get(base + "/robots.txt");
      assert.equal(robots.ok(), true);
      assert.ok((await robots.text()).includes("Sitemap: " + base + "/sitemap.xml"));
      const sitemap = await page.request.get(base + "/sitemap.xml");
      assert.equal(sitemap.ok(), true);
      const urls = await sitemap.text();
      assert.ok(urls.includes(base + "/jobs/" + sampleJob.id));
      assert.ok(!urls.includes(base + "/jobs/" + sampleDraft.id));
    }
    if (["login", "signup", "employer-registration", "employer-sign-in"].includes(name)) {
      assert.equal(await page.getByRole("navigation", { name: "SmartHire account options" }).count(), 0);
    }
    if (["applicant-home", "applicant-personal", "employer-overview", "admin"].includes(name)) {
      await page.locator("aside.navigation-card").first().waitFor();
      assert.equal(await page.locator("aside.navigation-card").first().evaluate((element) => getComputedStyle(element).backgroundColor), "rgb(255, 255, 255)");
    }
    assert.match(await page.locator("body").evaluate((element) => getComputedStyle(element).fontFamily), /Plus Jakarta Sans Variable/);
    if (name === "employer-overview") {
      await open(page, "/jobs", "Find jobs");
      await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Dashboard", exact: true }).click();
      await page.waitForURL((url) => url.pathname === "/employer");
      await page.getByRole("navigation", { name: "Employer workspace shortcuts" }).getByRole("link", { name: "Dashboard", exact: true }).click();
      await page.waitForURL((url) => url.pathname === "/employer");
      await page.getByRole("heading", { name: "Employer Dashboard", exact: true }).waitFor();
    }
    const canvas = { login: ".auth-shell", jobs: "main", "applicant-home": ".role-workspace",
      "employer-overview": ".role-workspace", admin: ".role-workspace" }[name];
    if (canvas) {
      assert.equal(await page.locator(canvas).evaluate((element) => getComputedStyle(element).backgroundColor),
        "rgb(243, 244, 246)", `${name} uses the shared gray canvas`);
    }
    if (name === "landing") {
      await page.waitForFunction(() => document.querySelector("#home img.hero-image")?.naturalWidth > 0);
      await page.locator("#about").getByText(/uses Google Gemini to process submitted résumé PDFs/).waitFor();
    }
    if (name === "job-application") {
      const resumePrivacy = page.getByRole("link", { name: "Résumé privacy" });
      assert.equal(await resumePrivacy.getAttribute("href"), "/#about");
      assert.equal(await page.getByText(/help the employer rank applications/).count(), 0);
    }
    if (name === "applicant-personal") await page.getByText("Edit personal information", { exact: true }).click();
    if (name === "applicant-education") await page.locator("#education summary").filter({ hasText: "Add education" }).click();
    if (name === "applicant-skills") await page.locator("#skills summary").filter({ hasText: "Add skill" }).click();
    if (name === "login-notice") {
      await page.getByRole("status").filter({ hasText: "Google sign-in could not be completed" }).waitFor();
      await page.getByRole("button", { name: "Show passwords" }).click();
      assert.equal(await page.locator("#password").getAttribute("type"), "text");
      assert.equal(await page.getByRole("link", { name: "Sign in as an employer" }).getAttribute("href"), "/employer-registration?mode=sign-in");
    }
    if (name === "login-invalid-password") {
      const email = emailFor("responsive-applicant");
      await page.locator("#email").fill(email);
      await page.locator("#password").fill("wrong");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.getByRole("alert").filter({ hasText: "Sign-in failed." }).waitFor();
      assert.equal(await page.locator("#email").inputValue(), email);
      assert.equal(await page.locator("#password").inputValue(), "");
    }
    if (name === "signup-invalid-password" || name === "employer-invalid-password") {
      const email = emailFor("responsive-registration");
      await page.locator("#displayName").fill("Sample Person");
      await page.locator("#email").fill(email);
      await page.locator("#password").fill("Example-Password1!");
      await page.locator("#confirmPassword").fill("Different-Password1!");
      await page.locator("form.auth-form button[type=submit]").click();
      await page.getByText("The passwords must match", { exact: false }).waitFor();
      assert.equal(await page.locator("#displayName").inputValue(), "Sample Person");
      assert.equal(await page.locator("#email").inputValue(), email);
      assert.equal(await page.locator("#password").inputValue(), "");
      assert.equal(await page.locator("#confirmPassword").inputValue(), "");
    }
    if (name === "signup-duplicate-email" || name === "employer-duplicate-email") {
      const email = emailFor(name === "signup-duplicate-email" ? "employer" : "admin");
      await page.locator("#displayName").fill("Sample Person");
      await page.locator("#email").fill(email);
      await page.locator("#password").fill("Example-Password1!");
      await page.locator("#confirmPassword").fill("Example-Password1!");
      await page.locator("form.auth-form button[type=submit]").click();
      await page.getByText("This email is already registered. Sign in or reset your password.", { exact: true }).waitFor();
      assert.equal(new URL(page.url()).pathname, path);
      assert.equal(await page.locator("#email").inputValue(), email);
      assert.equal(await page.locator("#email").getAttribute("aria-invalid"), "true");
    }
    if (name === "ranked-candidates") {
      const candidates = page.getByRole("list", { name: "Candidates" });
      assert.match(await candidates.getByRole("link").first().textContent(), /Fictional Demo Candidate.*Rank 1/s);
      assert.equal(await page.getByText("Candidate details", { exact: true }).count(), 0);
    }
    if (name === "job-results-navigation") {
      await page.setViewportSize({ width: 1440, height: 900 });
      assert.equal(await page.getByRole("region", { name: "Selected job details" }).count(), 0);
      await page.getByRole("link", { name: sampleJob.title, exact: true }).click();
      await page.getByRole("heading", { name: sampleJob.title, level: 1 }).waitFor();
      await page.getByRole("link", { name: "Back to jobs", exact: true }).click();
      await page.waitForURL((url) => url.pathname === "/jobs" && url.searchParams.get("q") === "Workshop");
    }
    if (name === "candidate-review") {
      await page.getByRole("link", { name: "Back to candidates" }).waitFor();
      assert.equal(await page.getByRole("list", { name: "Candidates" }).count(), 0);
      await page.getByText("Recommended for review", { exact: true }).waitFor();
      await page.getByText(/100% compatibility/).click();
      await page.getByText("Candidate details", { exact: true }).click();
    }
    if (name === "shortlist-review") {
      await page.getByRole("button", { name: "Invite to interview", exact: true }).waitFor();
      const back = page.getByRole("link", { name: "Back to shortlisted candidates" });
      assert.equal(new URL(await back.getAttribute("href"), base).pathname, "/employer/shortlisted");
    }
    if (name === "applicant-experience") await page.locator("#experience summary").filter({ hasText: "Add experience" }).click();
    if (name === "applicant-resume") {
      applicantRecord.resumeDownloadDenied = true;
      const download = await page.request.get(base + "/applicant/resume");
      assert.equal(download.status(), 200);
      assert.deepEqual(await download.body(), validResume);
      assert.equal(await page.getByRole("button", { name: "Analyze resume" }).count(), 0);
      applicantRecord.resumeDownloadDenied = false;
    }
    if (name === "mfa-setup") await page.getByRole("button", { name: "Set up an authenticator" }).click();
    if (name === "mfa" || name === "mfa-setup") {
      assert.equal(await page.getByRole("heading", { name: "Admin Dashboard", exact: true }).count(), 0);
      assert.equal(await page.locator(".auth-panel").count(), 1);
      await page.locator(".auth-code-slots span").last().waitFor();
      assert.equal(await page.locator(".auth-code-slots span").count(), 6);
    }
    if (name === "otp" || name === "mfa") {
      const input = page.locator('input[name="code"]');
      await input.fill("654321");
      await page.getByRole("button", { name: name === "otp" ? "Verify email" : "Verify code", exact: true }).click();
      await page.getByRole("alert").filter({
        hasText: name === "otp" ? "That code is invalid or expired." : "The code could not be verified.",
      }).waitFor();
      assert.equal(await input.inputValue(), "");
    }
    await page.evaluate(() => document.fonts.ready);
    if (name === "landing") {
      assert.match(await page.locator("#hero-title").evaluate((element) => getComputedStyle(element).fontFamily),
        /^"Plus Jakarta Sans Variable"/);
      assert.equal(await page.evaluate(() => Array.from(document.fonts).some((font) =>
        font.family.includes("Plus Jakarta Sans Variable") && font.status === "loaded")), true);
    }
    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 });
      await checkLayout(page, `${name} at ${width}px`);
      if (name === "job-editor") {
        const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Save new draft" }) });
        assert.equal(await form.getByLabel("Public listing logo").inputValue(), "Show on this listing");
        assert.equal(await form.locator("fieldset [name]:not([required])").count(), 0);
        assert.equal(await form.evaluate((element) => element.checkValidity()), false);
      }
      if (name === "published-job-edit") {
        assert.equal(await page.getByLabel(/Public listing logo/).inputValue(), "Keep private");
      }
      if (["employer-overview", "admin", "admin-users"].includes(name)) {
        const columns = await page.locator(".role-grid").first()
          .evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(" ").length);
        assert.equal(columns, width >= 1280 ? 3 : width >= 640 ? 2 : 1, `${name} card columns at ${width}px`);
      }
      if (width < 1024 && ["employer-overview", "admin"].includes(name)) {
        const workspace = name === "admin" ? "Admin workspace" : "Employer workspace";
        const menu = page.getByRole("button", { name: workspace + " menu", expanded: false });
        await menu.press("Enter");
        await page.getByRole("navigation", { name: workspace, exact: true }).waitFor();
        await page.keyboard.press("Escape");
        assert.equal(await menu.evaluate((element) => element === document.activeElement), true);
      }
      if (name === "landing" && width <= 1050) {
        const menu = page.getByRole("button", { name: "Open menu" });
        await menu.press("Enter");
        await page.getByRole("navigation", { name: "Main navigation" }).waitFor();
        await checkLayout(page, `expanded landing menu at ${width}px`);
        await page.keyboard.press("Escape");
        await menu.waitFor();
        assert.equal(await menu.getAttribute("aria-expanded"), "false");
        assert.equal(await menu.evaluate((el) => el === document.activeElement), true);
      }
      if (name === "applicant-home" && width < 1024) {
        const toggle = page.getByRole("button", { name: "Open workspace menu" });
        await toggle.press("Enter");
        const navigation = page.getByRole("navigation", { name: "Applicant navigation" });
        await navigation.getByRole("link", { name: "My Applications" }).waitFor();
        assert.equal(await navigation.getByRole("link", { name: "AI Resume Analysis" }).count(), 0);
        await page.keyboard.press("Escape");
        assert.equal(await toggle.evaluate((element) => element === document.activeElement), true);
      }
      if (["applicant-setup", "employer", "company-onboarding"].includes(name)) {
        const disclosureName = name === "applicant-setup" ? "Profile steps" : "Onboarding steps";
        const disclosure = page.getByRole("button", { name: disclosureName });
        if (width < 1024) {
          const expanded = page.getByRole("button", { name: disclosureName, expanded: true });
          const collapsed = page.getByRole("button", { name: disclosureName, expanded: false });
          await expanded.click();
          // The first click can reach the server-rendered button before hydration.
          await collapsed.waitFor({ timeout: 2000 }).catch(async () => {
            await expanded.click();
            await collapsed.waitFor();
          });
          await disclosure.click();
          await expanded.waitFor();
        } else {
          assert.equal(await disclosure.isVisible(), false);
        }
      }
      if (name === "otp") {
        assert.equal(await page.locator(".auth-code-slots span").count(), 6);
        assert.equal(await page.locator(".auth-code-slots").evaluate((el) => el.scrollWidth <= el.clientWidth), true);
      }
      if (shots.includes(width)) {
        await page.screenshot({ path: join(screenshots, `${name}-${width}.png`), fullPage: name !== "landing" || width < 768 });
      }
      checks++;
    }
    const shortControls = { login: ["#password", "Sign in"], signup: ["#confirmPassword", "Create applicant account"],
      "signup-duplicate-email": ["#email", "Create applicant account"],
      "employer-duplicate-email": ["#email", "Create account"],
      jobs: ['[name="location"]', "Find jobs"], "applicant-personal": ['[name="headline"]', "Save personal information"],
      "onboarding-personal": ['[name="headline"]', "Save personal information"],
      "job-editor": ['[name="experience_requirements"]', "Save new draft"],
      "published-job-edit": ['[name="experience_requirements"]', "Save listing changes"],
      otp: ["#signup-code", "Verify email"], "reset-password": ["#confirmPassword", "Update password"],
      "admin-reset-password": ["#authenticatorCode", "Update password"],
      mfa: ['[name="code"]', "Verify code"] };
    if (shortControls[name]) {
      const [input, button] = shortControls[name];
      await page.setViewportSize({ width: 360, height: 420 });
      await page.locator(input).focus();
      await page.getByRole("button", { name: button, exact: true }).click({ trial: true });
      await checkLayout(page, `${name} in shortened viewport`);
    }
    if (axe) {
      await page.setViewportSize({ width: 390, height: 850 });
      await page.addScriptTag({ content: axe.source });
      const violations = await page.evaluate(async () => (await window.axe.run({
        runOnly: { type: "rule", values: ["color-contrast", "label", "button-name", "link-name", "image-alt", "landmark-one-main"] },
      })).violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)]));
      assert.deepEqual(violations, [], `Accessibility findings on ${name}`);
    }
    console.log(`PASS: ${name} at all ${widths.length} widths`);
  }
  const hiringJob = { ...sampleJob, id: randomUUID(), title: "Hiring workflow fixture" };
  mock.jobs.push(hiringJob);
  const hiringApplication = { ...mock.applications[0], job_id: hiringJob.id, applicant_id: applicantRecord.user.id,
    applicant_name: "Sample Applicant", job_title: hiringJob.title, status: "submitted" };
  mock.applications.push(hiringApplication);
  const employerHiringPath = `/employer/jobs/${hiringJob.id}/candidates/${applicantRecord.user.id}`;
  const applicantHiringPath = `/applicant/applications/${hiringJob.id}`;
  await open(employer, employerHiringPath, "Candidate review");
  assert.equal(await employer.getByRole("heading", { name: "Interview and hiring" }).count(), 0);
  await employer.getByRole("button", { name: "Shortlist", exact: true }).click();
  await employer.getByRole("dialog").getByRole("button", { name: "Shortlist", exact: true }).click();
  await employer.getByText("Shortlisted", { exact: true }).waitFor();
  await open(employer, "/employer/shortlisted?q=Sample", "Shortlisted candidates");
  await employer.getByRole("list", { name: "Candidates" }).getByRole("link", { name: /Sample Applicant/ }).click();
  await employer.waitForURL((url) => url.pathname === `/employer/shortlisted/${hiringJob.id}/${applicantRecord.user.id}`);
  const shortlistBack = employer.getByRole("link", { name: "Back to shortlisted candidates" });
  assert.equal(new URL(await shortlistBack.getAttribute("href"), base).searchParams.get("q"), "Sample");
  const interviewControl = employer.getByLabel(/Interview date and time/);
  await interviewControl.fill("2099-01-01T14:00");
  await employer.getByLabel(/Meeting link or office address/).fill("Office reception");
  for (const width of widths) {
    await employer.setViewportSize({ width, height: 420 });
    await interviewControl.focus();
    assert.equal(await interviewControl.evaluate((input) => input === document.activeElement), true);
    await checkLayout(employer, `interview scheduling at ${width}px`);
    checks++;
  }
  await employer.getByRole("button", { name: "Invite to interview", exact: true }).click();
  await employer.getByText("Interview invited", { exact: true }).first().waitFor();
  await open(applicant, "/applicant/applications?q=Hiring", "My applications");
  await applicant.getByRole("link", { name: "View application", exact: true }).filter({ visible: true }).click();
  await applicant.waitForURL((url) => url.pathname === applicantHiringPath);
  await applicant.getByText("Office reception", { exact: true }).waitFor();
  await applicant.getByRole("button", { name: "Accept interview", exact: true }).click();
  await applicant.getByRole("dialog").getByRole("button", { name: "Accept interview", exact: true }).click();
  await applicant.getByText("Interview confirmed", { exact: true }).first().waitFor();
  hiringApplication.hiring_events.find((event) => event.interview_at).interview_at = "2020-01-01T06:00:00Z";
  await open(employer, employerHiringPath, "Candidate review");
  await employer.getByLabel(/Private interview notes/).fill("Private fixture notes");
  await employer.getByRole("button", { name: "Mark interview complete", exact: true }).click();
  await employer.getByRole("button", { name: "Invite to another round", exact: true }).waitFor();
  await employer.getByLabel("Offer details").fill("Written offer details");
  await employer.getByRole("button", { name: "Send offer", exact: true }).click();
  await employer.getByText("Offer received", { exact: true }).first().waitFor();
  await open(applicant, applicantHiringPath, hiringJob.title);
  await applicant.getByText("Written offer details", { exact: true }).waitFor();
  assert.equal(await applicant.getByText(/Private fixture notes/).count(), 0);
  for (const width of widths) {
    await applicant.setViewportSize({ width, height: 420 });
    await checkLayout(applicant, `applicant offer at ${width}px`);
    checks++;
  }
  await applicant.getByRole("button", { name: "Accept offer", exact: true }).click();
  await applicant.getByRole("dialog").getByRole("button", { name: "Accept offer", exact: true }).click();
  await applicant.getByText("Offer accepted", { exact: true }).first().waitFor();
  await open(employer, employerHiringPath, "Candidate review");
  await employer.getByRole("button", { name: "Confirm hire", exact: true }).click();
  await employer.getByRole("dialog").getByRole("button", { name: "Confirm hire", exact: true }).click();
  await employer.getByText("Hired", { exact: true }).first().waitFor();
  await open(employer, "/employer/hiring-records", "Hiring records");
  await employer.getByRole("table", { name: "Hiring records table" }).getByText("Hired", { exact: true }).waitFor();
  for (const width of widths) {
    await employer.setViewportSize({ width, height: 420 });
    await checkLayout(employer, `hiring records at ${width}px`);
    checks++;
  }
  await open(applicant, applicantHiringPath, hiringJob.title);
  await applicant.getByText("Hired", { exact: true }).first().waitFor();
  mock.applications.splice(mock.applications.indexOf(hiringApplication), 1);
  mock.jobs.splice(mock.jobs.indexOf(hiringJob), 1);
  await employer.setViewportSize({ width: 1440, height: 850 });
  console.log("PASS: Applicant and employer interview, offer and hiring records workflow");
  await open(employer, "/employer/jobs/" + editableListing.id + "/edit", "Edit job listing");
  await employer.getByLabel("Job title", { exact: true }).fill("Edited fixture listing");
  await employer.getByRole("button", { name: "Save listing changes" }).click();
  await employer.getByText("Saved.", { exact: true }).waitFor();
  await open(employer, "/employer/jobs", "Manage jobs");
  const editableCard = employer.getByRole("listitem").filter({ has: employer.getByRole("heading", { name: "Edited fixture listing" }) });
  const deleteListing = editableCard.getByRole("button", { name: "Delete listing" });
  const deletionDialog = employer.getByRole("dialog", { name: "Delete listing?" });
  await deleteListing.click();
  await deletionDialog.waitFor();
  for (const width of widths) {
    await employer.setViewportSize({ width, height: 360 });
    await checkLayout(employer, `delete listing confirmation at ${width}px`);
    checks++;
  }
  await employer.keyboard.press("Escape");
  await deletionDialog.waitFor({ state: "hidden" });
  await deleteListing.and(employer.locator(":focus")).waitFor();
  await deleteListing.click();
  await deletionDialog.getByRole("button", { name: "Delete listing" }).click();
  await editableCard.waitFor({ state: "hidden" });
  assert.equal(mock.jobs.some((job) => job.id === editableListing.id), false);
  const appliedCard = employer.getByRole("listitem").filter({ has: employer.getByRole("heading", { name: sampleJob.title }) });
  await appliedCard.getByRole("button", { name: "Delete listing" }).waitFor();
  await appliedCard.getByRole("button", { name: "Close listing", exact: true }).click();
  await employer.getByRole("dialog").getByRole("button", { name: "Close listing", exact: true }).click();
  await appliedCard.getByRole("button", { name: "Reopen listing", exact: true }).click();
  const reopenDialog = employer.getByRole("dialog", { name: "Reopen listing?" });
  await reopenDialog.waitFor();
  for (const width of widths) {
    await employer.setViewportSize({ width, height: 360 });
    await checkLayout(employer, `reopen listing confirmation at ${width}px`);
    checks++;
  }
  await reopenDialog.getByRole("button", { name: "Reopen listing", exact: true }).click();
  await appliedCard.getByRole("link", { name: "View published job" }).waitFor();
  assert.equal(mock.jobs.find(({ id }) => id === sampleJob.id).closed_at, null);
  assert.equal(mock.applications.filter(({ job_id }) => job_id === sampleJob.id).length, 2);
  await employer.setViewportSize({ width: 1440, height: 850 });
  await open(applicant, "/jobs/" + sampleJob.id, sampleJob.title);
  await applicant.getByText("0% compatibility", { exact: true }).waitFor();
  const shareResume = applicant.getByRole("checkbox", { name: /Share this PDF/ });
  assert.equal(await applicant.getByRole("checkbox").count(), 1);
  for (const width of widths) {
    await applicant.setViewportSize({ width, height: 360 });
    await shareResume.focus();
    await shareResume.scrollIntoViewIfNeeded();
    assert.equal(await shareResume.evaluate((input) => input === document.activeElement), true);
    await checkLayout(applicant, `résumé sharing at ${width}px in shortened viewport`);
    checks++;
  }
  await applicant.setViewportSize({ width: 390, height: 850 });
  await shareResume.check();
  pendingScreeningWrite = new Promise((resolve) => { releaseScreening = resolve; });
  await applicant.getByRole("button", { name: "Apply now" }).click();
  await applicant.getByRole("link", { name: "View application status" }).waitFor();
  const submitted = mock.applications.find(({ applicant_id }) => applicant_id === applicantRecord.user.id);
  assert.ok(submitted?.submitted_resume_version);
  assert.deepEqual(mock.resumes.get(applicantRecord.user.id + "/applications/" + submitted.submitted_resume_version + ".pdf"), validResume);
  await applicant.goto(base + "/applicant/applications");
  await applicant.getByText("Submitted", { exact: true }).filter({ visible: true }).waitFor();
  assert.equal(await applicant.getByText(/Pending screening|Being screened|AI screening not authorized/).count(), 0);
  await open(employer, "/employer/jobs/" + sampleJob.id + "/candidates?q=Sample+Applicant", "Candidates for " + sampleJob.title);
  const submittedList = employer.getByRole("list", { name: "Candidates" });
  await submittedList.getByText(/^(Pending screening|Being screened)$/).waitFor();
  releaseScreening();
  pendingScreeningWrite = undefined;
  await submittedList.getByText("Screening completed", { exact: true }).waitFor({ timeout: 25_000 });
  await submittedList.getByRole("link", { name: /Sample Applicant/ }).click();
  await employer.getByText("50% compatibility", { exact: true }).click();
  await employer.getByText("“Communicated weekly order updates.”", { exact: true }).waitFor();
  await applicant.reload();
  assert.equal(await applicant.getByText(/Screening completed|Withdraw AI consent|Report a screening correction/).count(), 0);
  assert.equal(mock.applications.find(({ applicant_id }) => applicant_id === applicantRecord.user.id)?.compatibility.score, 50);
  for (const width of widths) {
    await applicant.setViewportSize({ width, height: 850 });
    await checkLayout(applicant, `completed screening at ${width}px`);
    checks++;
  }
  const duplicateSession = mock.createSession(applicantRecord);
  const duplicate = await fetch(api + "/rest/v1/rpc/submit_resume_application", {
    method: "POST", headers: { Authorization: "Bearer " + duplicateSession.access_token, "Content-Type": "application/json" },
    body: JSON.stringify({ target: sampleJob.id, employer: sampleJob.company_id, version: submitted.submitted_resume_version, share_resume: true, screen: true, rank: true }),
  });
  assert.equal((await duplicate.json()).code, "23505");
  const quotaRecord = mock.account("responsive-quota-applicant");
  quotaRecord.profile.display_name = "Fictional Quota Applicant";
  quotaRecord.details = { headline: "Workshop assistant", location: "Manila", no_work_experience: true };
  pdf.setTitle("Fictional quota test");
  mock.resumes.set(quotaRecord.user.id + "/resume.pdf", Buffer.from(await pdf.save()));
  const quotaApplicant = await newPage(quotaRecord);
  await open(quotaApplicant, "/jobs/" + sampleJob.id, sampleJob.title);
  await quotaApplicant.getByRole("checkbox", { name: /Share this PDF/ }).check();
  await quotaApplicant.getByRole("button", { name: "Apply now" }).click();
  await quotaApplicant.getByRole("link", { name: "View application status" }).waitFor();
  const quotaApplication = mock.applications.find(({ applicant_id }) => applicant_id === quotaRecord.user.id);
  assert.ok(quotaApplication);
  for (let attempt = 0; attempt < 30 && quotaApplication.screening_status !== "pending"; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.equal(quotaApplication.compatibility, null);
  await quotaApplicant.goto(base + "/applicant/applications");
  await quotaApplicant.getByText("Submitted", { exact: true }).filter({ visible: true }).waitFor();
  assert.equal(await quotaApplicant.getByText("Pending screening", { exact: true }).count(), 0);
  console.log("PASS: Gemini HTTP 429 leaves the submitted application visible and unranked");
  await guest.goto(base + "/jobs?q=Workshop&location=Manila&skill=spreadsheet+reporting&type=Full-time&arrangement=Hybrid");
  await guest.getByRole("link", { name: sampleJob.title }).waitFor();
  assert.equal(await guest.getByText("Private workshop draft", { exact: true }).count(), 0);
  await guest.goto(base + "/jobs?q=Workshop&location=Cebu");
  await guest.getByText("No open jobs match your search.").waitFor();
  await applicant.goto(base + "/applicant/applications?q=Workshop&status=submitted");
  await applicant.setViewportSize({ width: 390, height: 850 });
  await applicant.getByRole("heading", { name: sampleJob.title }).waitFor();
  await applicant.goto(base + "/applicant/applications?status=declined");
  await applicant.getByText("No applications match your search.").waitFor();
  await applicant.goto(base + "/applicant/profile#resume");
  await applicant.getByRole("button", { name: "Remove resume" }).click();
  const dialog = applicant.getByRole("dialog", { name: "Remove your resume?" });
  await dialog.waitFor();
  await applicant.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.equal(await applicant.getByRole("button", { name: "Remove resume" }).evaluate((el) => el === document.activeElement), true);
  for (let i = 1; i <= 13; i++) {
    mock.jobs.push({ ...sampleJob, id: randomUUID(), title: "Fictional archive role " + i,
      published_at: new Date(Date.UTC(2024, 0, i)).toISOString() });
  }
  await guest.goto(base + "/jobs?q=Fictional+archive+role&sort=oldest");
  const titles = guest.locator("main h3 a:visible");
  assert.equal(await titles.count(), 12);
  assert.equal(await titles.first().textContent(), "Fictional archive role 1");
  await guest.getByRole("link", { name: "Next", exact: true }).click();
  await guest.waitForURL((url) => url.searchParams.get("page") === "2");
  await titles.filter({ hasText: /^Fictional archive role 13$/ }).waitFor();
  assert.equal(await titles.count(), 1);
  assert.equal(await titles.first().textContent(), "Fictional archive role 13");
  await guest.goto(base + "/jobs?q=Fictional+archive+role&sort=oldest&size=24");
  assert.equal(await titles.count(), 13);
  assert.equal(await guest.getByRole("link", { name: "Next", exact: true }).count(), 0);
  for (const path of ["/employer/jobs/new", "/admin/users"]) {
    await applicant.goto(base + path);
    await applicant.waitForURL((url) => url.pathname === "/applicant");
  }
  await adminMfa.goto(base + "/admin/applications");
  await adminMfa.getByRole("heading", { name: "Verify your authenticator" }).waitFor();
  assert.equal(await adminMfa.getByRole("heading", { name: "Application Monitoring" }).count(), 0);
  await adminMfa.getByRole("textbox", { name: "Authenticator code" }).fill("123456");
  await adminMfa.getByRole("button", { name: "Verify code", exact: true }).click();
  await adminMfa.getByRole("heading", { name: "Application Monitoring" }).waitFor();
  const moderated = { ...sampleJob, id: randomUUID(), title: "Moderation fixture" };
  mock.jobs.push(moderated);
  await admin.goto(base + "/admin/jobs?q=Moderation+fixture");
  await admin.getByRole("button", { name: "Close job" }).click();
  const moderation = admin.getByRole("dialog", { name: "Close job?" });
  await moderation.getByRole("button", { name: "Close job" }).click();
  await admin.getByText(/^closed · Posted/i).waitFor();
  assert.ok(moderated.closed_at);
  await guest.goto(base + "/jobs/" + moderated.id);
  await guest.getByText("This page could not be found.", { exact: true }).waitFor();
  console.log("PASS: Nested route guards, Admin MFA, ranked candidates and confirmed moderation");
  console.log("PASS: Job filters, application filters, and keyboard resume dialog");
  console.log("PASS: Automatic employer screening and ranking, applicant decision status, and duplicate application prevention");
  const pendingCandidate = mock.applications[1];
  pendingCandidate.screening_status = "pending";
  pendingCandidate.submitted_at = new Date().toISOString();
  const jobCandidates = "/employer/jobs/" + sampleJob.id + "/candidates";
  await employer.setViewportSize({ width: 1440, height: 900 });
  await open(employer, jobCandidates + "?q=Unmatched", "Candidates for " + sampleJob.title);
  const filtered = employer.getByRole("list", { name: "Candidates" });
  await filtered.getByText("Pending screening", { exact: true }).waitFor();
  pendingCandidate.screening_status = "completed";
  pendingCandidate.compatibility = { ...mock.applications[0].compatibility, version: "concept-v1-resume" };
  pendingCandidate.shared_qualifications = { skills: ["Communication"], education: [], experience: [] };
  pendingCandidate.screening_correction = "My fictional résumé also mentions SQL reporting.";
  await filtered.getByText(/Rank 2.*Provisional/).waitFor({ timeout: 25_000 });
  await filtered.getByRole("link", { name: /Unmatched Fixture/ }).click();
  await employer.waitForURL((url) => url.pathname === jobCandidates + "/" + pendingCandidate.applicant_id);
  await employer.getByRole("heading", { name: "Résumé screening summary" }).waitFor();
  await employer.getByText("Verify a missing résumé skill", { exact: true }).click();
  await employer.setViewportSize({ width: 320, height: 420 });
  await employer.getByLabel("Evidence and correction reason").focus();
  await employer.getByRole("button", { name: "Verify skill and update score" }).click({ trial: true });
  await checkLayout(employer, "screening correction in shortened viewport");
  await employer.setViewportSize({ width: 1440, height: 900 });
  await employer.screenshot({ path: join(screenshots, "screening-results-1440.png"), fullPage: true });
  console.log("PASS: Pending candidates refresh automatically, retain job-wide rank after filtering, and show provisional evidence");
  const submittedCandidate = jobCandidates + "/" + applicantRecord.user.id + "?q=" + encodeURIComponent(applicantRecord.profile.display_name);
  await open(employer, submittedCandidate, "Candidate review");
  await employer.getByRole("button", { name: "Decline", exact: true }).click();
  await employer.getByRole("dialog").getByRole("button", { name: "Decline", exact: true }).click();
  const hideCandidate = employer.getByRole("button", { name: "Hide declined candidate", exact: true });
  await hideCandidate.click();
  const hideDialog = employer.getByRole("dialog", { name: "Hide declined candidate?" });
  await hideDialog.waitFor();
  for (const width of widths) {
    await employer.setViewportSize({ width, height: 360 });
    await checkLayout(employer, `hide declined candidate confirmation at ${width}px`);
    checks++;
  }
  await hideDialog.getByRole("button", { name: "Hide declined candidate", exact: true }).click();
  await employer.getByText("No candidates match your filters.", { exact: true }).waitFor();
  await open(applicant, "/applicant/applications", "My applications");
  await applicant.getByText("Declined", { exact: true }).filter({ visible: true }).waitFor();
  console.log("PASS: Hiding a declined candidate preserves the applicant's history");
  await open(employer, "/employer/jobs", "Manage jobs");
  await appliedCard.getByRole("button", { name: "Delete listing" }).click();
  await employer.getByRole("dialog", { name: "Delete listing?" }).getByText(/disappear from applicants’ histories/).waitFor();
  await employer.getByRole("dialog", { name: "Delete listing?" }).getByRole("button", { name: "Delete listing" }).click();
  await appliedCard.waitFor({ state: "hidden" });
  await open(applicant, "/applicant/applications", "My applications");
  assert.equal(await applicant.getByText(sampleJob.title, { exact: true }).count(), 0);
  assert.equal(mock.applications.some(({ job_id }) => job_id === sampleJob.id), false);
  console.log("PASS: Deleting a listing removes applications from applicant history");
  const paginationJobs = Array.from({ length: 25 }, (_, index) => ({
    ...sampleJob, id: randomUUID(), title: `Pagination fixture ${index + 1}`,
  }));
  mock.jobs.push(...paginationJobs);
  for (const [size, count] of [[24, 24], [48, 25]]) {
    await open(applicant, `/jobs?q=Pagination+fixture&size=${size}`, "Find jobs");
    assert.equal(await applicant.getByText(/% compatibility$/).count(), count);
    assert.equal(await applicant.getByText("Compatibility previews are temporarily unavailable.").count(), 0);
  }
  const paginationJob = paginationJobs[0];
  mock.applications.push(...Array.from({ length: 16 }, (_, index) => ({
    ...pendingCandidate, job_id: paginationJob.id, applicant_id: randomUUID(), applicant_name: `Pagination candidate ${index + 1}`,
    status: "submitted", screening_status: null, screening_correction: null, compatibility: null,
  })));
  await guest.setViewportSize({ width: 390, height: 420 });
  await open(guest, "/jobs?q=Pagination+fixture", "Find jobs");
  await guest.getByRole("navigation", { name: "Pagination" }).getByRole("link", { name: "Next" }).click();
  await guest.waitForURL((url) => url.searchParams.get("page") === "2" && url.hash === "#open-positions");
  await guest.getByRole("link", { name: /^Pagination fixture \d+$/ }).first().click();
  await guest.getByRole("link", { name: "Back to jobs", exact: true }).click();
  await guest.waitForURL((url) => url.searchParams.get("page") === "2" && url.searchParams.get("q") === "Pagination fixture");
  await open(employer, "/employer/candidates", "Manage jobs");
  assert.equal(new URL(employer.url()).pathname, "/employer/jobs");
  const pagedCandidates = "/employer/jobs/" + paginationJob.id + "/candidates";
  await employer.setViewportSize({ width: 390, height: 420 });
  await open(employer, pagedCandidates + "?q=Pagination", "Candidates for " + paginationJob.title);
  await employer.getByRole("navigation", { name: "Pagination" }).getByRole("link", { name: "Next" }).click();
  await employer.waitForURL((url) => url.searchParams.get("page") === "2" && url.hash === "#candidate-results");
  await employer.getByRole("list", { name: "Candidates" }).getByRole("link").click();
  await employer.getByRole("heading", { name: "Candidate review", exact: true }).waitFor();
  await employer.getByRole("link", { name: "Back to candidates", exact: true }).click();
  await employer.waitForURL((url) => url.pathname === pagedCandidates && url.searchParams.get("page") === "2" && url.searchParams.get("q") === "Pagination");
  console.log("PASS: Job and candidate detail navigation restores filtered pagination");
  console.log(`PASS: ${checks} viewport checks. Screenshots: ${screenshots}`);
} catch (error) {
  console.error(logs.slice(-3500));
  throw error;
} finally {
  releaseScreening?.();
  await browser?.close();
  if (worker.exitCode === null && worker.signalCode === null) {
    const exited = once(worker, "exit");
    if (process.platform === "win32") {
      try {
        execFileSync("taskkill.exe", ["/pid", String(worker.pid), "/t", "/f"], { stdio: "ignore" });
      } catch {
        worker.kill();
      }
    } else worker.kill();
    await exited;
  }
  mock.server.closeAllConnections();
  await new Promise((resolve) => mock.server.close(resolve));
}
