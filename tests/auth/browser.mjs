import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { once } from "node:events";
import { createAuthMock, emailFor, password } from "./mock-supabase.mjs";
import { runEmployerScenarios } from "../employer/browser.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve("playwright-core", {
  paths: [process.env.SMARTHIRE_TEST_TOOLS ?? process.cwd()],
}));
const { PDFDocument } = require("pdf-lib");
const mock = createAuthMock();
const bind = async (server) => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
};
const apiPort = await bind(mock.server);
const reservation = createServer();
const appPort = await bind(reservation);
await new Promise((resolve) => reservation.close(resolve));
const base = `http://127.0.0.1:${appPort}`;
const dev = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", String(appPort)], {
  env: {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${apiPort}`,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_mock",
    SUPABASE_RESUME_STORAGE_KEY: "sb_secret_mock",
    SUPABASE_COMPANY_LOGO_STORAGE_KEY: "sb_secret_mock",
    SUPABASE_COMPANY_VERIFICATION_STORAGE_KEY: "sb_secret_mock",
    APP_ORIGIN: base,
    AUTH_RECOVERY_SECRET: "mock-only-recovery-secret-32-characters",
    NEXT_TELEMETRY_DISABLED: "1",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let logs = "";
dev.stdout.on("data", (chunk) => { logs += chunk; });
dev.stderr.on("data", (chunk) => { logs += chunk; });
let browser;

try {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Next.js startup timed out")), 60000);
    dev.once("exit", (code) => { clearTimeout(timeout); reject(new Error(`Next.js exited: ${code}`)); });
    dev.stdout.on("data", () => {
      if (logs.includes("Ready in")) { clearTimeout(timeout); resolve(); }
    });
  });

  browser = await chromium.launch({ channel: process.env.SMARTHIRE_BROWSER ?? "msedge" });
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", (error) => { logs += `Browser error: ${error.message}\n`; });
  page.on("console", (message) => {
    if (message.type() === "error") logs += `Browser console: ${message.text()}\n`;
  });
  page.on("requestfailed", (request) => {
    logs += `Browser request failed: ${new URL(request.url()).pathname} ${request.failure()?.errorText}\n`;
  });
  page.setDefaultTimeout(25000);
  page.setDefaultNavigationTimeout(60000);
  const open = (path) => page.goto(base + path, { waitUntil: "load" });
  const at = (path) => page.waitForURL((url) => url.pathname === path);
  const text = (message) => page.getByText(message, { exact: false }).first().waitFor();
  const button = (label) => page.getByRole("button", { name: label, exact: true }).click();
  const fillRegistration = async (confirmation = password) => {
    await page.locator("#displayName").fill("Sample Applicant");
    await page.locator("#email").fill(emailFor("applicant"));
    await page.locator("#password").fill(password);
    await page.locator("#confirmPassword").fill(confirmation);
  };
  const logIn = async (name, secret = password) => {
    await open("/login");
    await page.locator("#email").fill(emailFor(name));
    await page.locator("#password").fill(secret);
    await button("Sign in");
  };
  const logOut = async () => {
    const workspaceMenu = page.getByRole("button", { name: "Open workspace menu" });
    const account = page.getByText("Account", { exact: true });
    const signOut = page.getByRole("button", { name: "Sign out", exact: true });
    await workspaceMenu.or(account).or(signOut).filter({ visible: true }).first().waitFor();
    if (await workspaceMenu.isVisible()) await workspaceMenu.click();
    if (await account.isVisible()) await account.click();
    await button("Sign out");
    await at("/login");
  };

  for (const path of ["/onboarding", "/applicant", "/employer", "/admin"]) {
    await open(path);
    await at("/login");
  }
  assert.equal((await page.request.get(base + "/applicant/resume")).status(), 401);

  await open("/signup");
  await page.getByRole("button", { name: "Continue with Google" }).waitFor();
  await button("Show passwords");
  await page.locator("#password[type=text]").waitFor();
  await button("Hide passwords");
  await fillRegistration("unmatched-password");
  await button("Create applicant account");
  await text("The passwords must match");
  assert.notEqual(await page.locator("#displayName").inputValue(), "");
  assert.notEqual(await page.locator("#email").inputValue(), "");
  assert.equal(await page.locator("#password").inputValue(), "");
  assert.equal(await page.locator("#confirmPassword").inputValue(), "");
  assert.equal(mock.calls.filter(({ path }) => path === "/auth/v1/signup").length, 0);

  await fillRegistration();
  await page.locator("form.auth-form").evaluate((form) => {
    const field = document.createElement("input");
    field.type = "hidden";
    field.name = "role";
    field.value = "admin";
    form.appendChild(field);
  });
  await button("Create applicant account");
  await at("/verify-email");
  assert.equal(mock.accounts.get(emailFor("applicant")).profile.role, "applicant");
  await open("/signup");
  await fillRegistration();
  await button("Create applicant account");
  await text("This email is already registered. Sign in or reset your password.");
  await at("/signup");

  await logIn("applicant");
  await text("Confirm your email before signing in.");
  await open("/verify-email");
  await text("Check your spam or junk folder.");
  const slots = page.locator(".auth-code-slots span");
  assert.equal(await slots.count(), 6);
  const code = page.getByRole("textbox", { name: "Verification code" });
  await page.locator("#signup-code:focus").waitFor();
  await code.pressSequentially("ab999999");
  assert.equal(await code.inputValue(), "999999");
  await code.press("ArrowLeft");
  assert.equal(await code.evaluate((input) => input.selectionStart), 5);
  await button("Verify email");
  await text("That code is invalid or expired.");
  mock.expireSignupCode(emailFor("applicant"));
  await code.fill("012345");
  await button("Verify email");
  await text("That code is invalid or expired.");
  const countdown = page.getByRole("button", { name: /^Resend code in \d+s$/ });
  assert.equal(await countdown.isDisabled(), true);
  await page.locator("form.auth-resend").evaluate((form) => form.requestSubmit());
  await text("Wait before requesting another code.");
  assert.equal(mock.calls.filter(({ path }) => path === "/auth/v1/resend").length, 0);
  const resend = page.getByRole("button", { name: "Resend code", exact: true });
  await resend.waitFor({ timeout: 65000 });
  await resend.click();
  await text("If your signup is pending, a new code will arrive shortly.");
  assert.equal(await countdown.isDisabled(), true);
  await code.evaluate((input) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text", "654 321");
    input.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  });
  assert.equal(await code.inputValue(), "654321");
  assert.deepEqual(await slots.allTextContents(), ["6", "5", "4", "3", "2", "1"]);
  await button("Verify email");
  await at("/onboarding");
  await text("Set up your Applicant profile");
  const registered = mock.accounts.get(emailFor("applicant"));
  assert.equal(registered.profile.display_name, "Sample Applicant");
  await open("/applicant");
  await at("/onboarding");
  await open("/applicant/profile");
  await at("/onboarding");

  const profileNavigation = page.getByRole("navigation", { name: "Applicant profile sections" });
  await page.waitForURL((url) => url.hash === "#personal");
  assert.equal(await profileNavigation.locator('[aria-disabled="true"]').count(), 5);
  await page.evaluate(() => { window.location.hash = "review"; });
  await page.waitForURL((url) => url.hash === "#personal");
  assert.equal(await page.locator('[name="display_name"]').inputValue(), "Sample Applicant");
  assert.equal(await page.locator('[name="headline"]').evaluate((input) => input.required), true);
  await page.getByLabel("Professional headline").fill("Junior developer");
  await page.getByLabel("City or region").fill("Manila");
  await button("Save personal information");
  await page.locator("#education").waitFor();
  await button("Skip education and continue");
  await page.locator("#skills").waitFor();
  assert.ok(registered.profile.applicant_education_reviewed_at);
  await logOut();
  await logIn("applicant");
  await at("/onboarding");
  await page.locator("#skills").waitFor();
  await page.locator("#skills").getByLabel("Skill", { exact: true }).fill("TypeScript");
  await button("Add skill");
  await page.locator("#experience").waitFor();
  await page.getByText("Yes, I have work experience", { exact: true }).click();
  await page.locator('#experience [name="job_title"]').filter({ visible: true }).waitFor();
  await button("No, I have no work experience yet");
  await page.locator("#resume").waitFor();
  assert.equal(registered.details.no_work_experience, true);
  assert.equal(registered.entries.experience.length, 0);
  assert.equal(await page.getByRole("button", { name: "Finish setup" }).isVisible(), false);

  const resume = page.locator("#resume");
  assert.equal((await page.request.post(base + "/applicant/resume", {
    headers: { origin: base, "content-type": "application/pdf" }, data: Buffer.from("not a PDF"),
  })).status(), 422);
  assert.equal((await page.request.post(base + "/applicant/resume", {
    headers: { origin: base, "content-type": "application/pdf" }, data: Buffer.alloc(5 * 1024 * 1024 + 1),
  })).status(), 413);
  const upload = async (label, height) => {
    const pdf = await PDFDocument.create();
    pdf.addPage([600, height]);
    const bytes = Buffer.from(await pdf.save());
    await resume.locator('input[type="file"]').setInputFiles({ name: "resume.pdf", mimeType: "application/pdf", buffer: bytes });
    const uploaded = page.waitForResponse((response) => new URL(response.url()).pathname === "/applicant/resume" && response.request().method() === "POST");
    await resume.getByRole("button", { name: label }).click();
    assert.equal((await uploaded).status(), 200);
    const downloaded = await page.request.get(base + "/applicant/resume");
    assert.equal(downloaded.status(), 200);
    assert.deepEqual(await downloaded.body(), bytes);
  };
  await upload("Upload resume", 800);
  await page.locator("#review").waitFor();
  assert.equal(registered.entries.education.length, 0);
  await button("Finish setup");
  await at("/applicant");
  await text("Applicant dashboard");
  assert.ok(registered.profile.applicant_onboarding_completed_at);

  await open("/applicant/profile#resume");
  await resume.waitFor();
  await upload("Replace resume", 801);
  await resume.getByRole("button", { name: "Remove resume" }).click();
  await page.getByRole("dialog", { name: "Remove your resume?" }).getByRole("button", { name: "Remove resume" }).click();
  await resume.getByRole("button", { name: "Upload resume" }).waitFor();
  assert.equal((await page.request.get(base + "/applicant/resume")).status(), 404);
  await open("/applicant/profile");
  await text("My profile");
  const education = page.locator("#education");
  await education.locator("summary").filter({ hasText: /^Add education$/ }).click();
  for (const institution of ["City University", "Fictional College"]) {
    await education.locator('[name="institution"]').filter({ visible: true }).fill(institution);
    await education.locator('[name="credential"]').filter({ visible: true }).fill("IT studies");
    await education.locator('[name="start_date"]').filter({ visible: true }).fill("2024-08-01");
    await education.getByRole("button", { name: "Add education", exact: true }).click();
    await education.locator("summary").filter({ hasText: institution }).waitFor();
  }
  assert.equal(registered.entries.education.length, 2);
  const experience = page.locator("#experience");
  await experience.locator("summary").filter({ hasText: /^Add experience$/ }).click();
  for (const employer of ["Sample Studio", "Fictional Agency"]) {
    await experience.locator('[name="employer"]').filter({ visible: true }).fill(employer);
    await experience.locator('[name="job_title"]').filter({ visible: true }).fill("Intern");
    await experience.locator('[name="start_date"]').filter({ visible: true }).fill("2025-06-01");
    await experience.getByRole("button", { name: "Add experience", exact: true }).click();
    await experience.locator("summary").filter({ hasText: employer }).waitFor();
  }
  assert.equal(registered.details.no_work_experience, false);
  assert.equal(registered.entries.experience.length, 2);
  console.log("PASS: Verified mandatory setup, optional education, interrupted progress, no-experience completion, private resume and profile editing");
  for (const path of ["/login", "/signup", "/employer", "/admin"]) {
    await open(path);
    await at("/applicant");
  }

  await open("/reset-password");
  await text("This reset session is invalid or has expired.");
  await open("/applicant");
  const stored = (await context.cookies()).find(({ name }) => name.endsWith("-auth-token"));
  assert.ok(stored?.value.startsWith("base64-"));
  const session = JSON.parse(Buffer.from(stored.value.slice(7), "base64url").toString());
  session.expires_at = Math.floor(Date.now() / 1000) - 60;
  await context.addCookies([{ ...stored, value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url") }]);
  const refreshes = mock.refreshCount();
  await open("/applicant");
  await text("Applicant dashboard");
  assert.ok(mock.refreshCount() > refreshes);
  await page.reload();
  await text("Applicant dashboard");
  const activeCookie = (await context.cookies()).find(({ name }) => name.endsWith("-auth-token"));
  const { refresh_token: refreshToken } = JSON.parse(Buffer.from(activeCookie.value.slice(7), "base64url").toString());
  await logOut();
  const reuse = await fetch(`http://127.0.0.1:${apiPort}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  assert.equal(reuse.status, 400);
  assert.equal((await reuse.json()).code, "refresh_token_not_found");
  await open("/applicant");
  await at("/login");

  await logIn("applicant", "wrong");
  await text("Sign-in failed.");
  assert.equal(await page.locator("#email").inputValue(), emailFor("applicant"));
  assert.equal(await page.locator("#password").inputValue(), "");
  await logIn("suspended");
  await text("This account is suspended.");
  await logIn("missing");
  await text("Your account could not be verified.");
  await logIn("employer");
  await at("/employer");
  assert.equal((await page.request.get(base + "/applicant/resume")).status(), 403);
  await open("/admin");
  await at("/employer");
  await open("/applicant");
  await at("/employer");
  await logOut();
  await logIn("admin");
  await at("/admin");
  await open("/employer");
  await at("/admin");
  await logOut();

  await open("/auth/callback?error=access_denied");
  await text("Google sign-in was cancelled.");
  await open("/auth/callback?code=invalid&next=https%3A%2F%2Fexample.test");
  await text("Google sign-in could not be completed.");
  await open("/auth/callback?error_code=identity_already_exists");
  await text("Google sign-in could not be completed.");
  await button("Continue with Google");
  await at("/onboarding");
  assert.equal(mock.accounts.get(emailFor("google-new")).profile.role, "applicant");
  await page.reload();
  await text("Set up your Applicant profile");
  assert.equal(await page.locator('[name="display_name"]').inputValue(), "Fictional Google Applicant");
  await logOut();
  const knownUserId = mock.accounts.get(emailFor("applicant")).user.id;
  mock.selectGoogleAccount("applicant");
  await open("/signup");
  await button("Continue with Google");
  await at("/applicant");
  assert.equal(mock.accounts.get(emailFor("applicant")).user.id, knownUserId);
  await logOut();
  mock.selectGoogleAccount("employer");
  await button("Continue with Google");
  await at("/employer");
  await logOut();
  mock.selectGoogleAccount("suspended");
  await button("Continue with Google");
  await text("This account is suspended.");
  mock.selectGoogleAccount("unverified");
  await button("Continue with Google");
  await text("Confirm your email before signing in.");

  const recoveryMessage = "If an account exists for that email";
  for (const name of ["unknown", "applicant"]) {
    await open("/forgot-password");
    await page.locator("#email").fill(emailFor(name));
    await button("Send reset link");
    await text(recoveryMessage);
  }
  await open("/auth/confirm?token_hash=expired&type=recovery");
  await button("Continue");
  await text("This link is invalid or expired");
  const recoveryUrl = new URL(mock.recoveryEmails.get(emailFor("applicant")));
  assert.equal(recoveryUrl.origin, base);
  assert.equal(recoveryUrl.pathname, "/auth/confirm");
  assert.equal(recoveryUrl.searchParams.get("type"), "recovery");
  await page.goto(recoveryUrl.href);
  await button("Continue");
  await at("/reset-password");
  await page.locator("#password").fill("weak-test-password");
  await page.locator("#confirmPassword").fill("weak-test-password");
  await button("Update password");
  await page.locator("#password-error").waitFor();
  const newPassword = "New-test-password1!";
  await page.locator("#password").fill(newPassword);
  await page.locator("#confirmPassword").fill(newPassword);
  await button("Update password");
  await at("/login");
  await text("Your password was updated.");
  await page.goto(recoveryUrl.href);
  await button("Continue");
  await text("This link is invalid or expired");
  await logIn("applicant", password);
  await text("Sign-in failed.");
  await logIn("applicant", newPassword);
  await at("/applicant");

  mock.accounts.get(emailFor("applicant")).profile.account_status = "suspended";
  await open("/applicant");
  await at("/login");
  await text("This account is suspended.");
  await open("/forgot-password");
  await page.locator("#email").fill(emailFor("recovery-admin"));
  await button("Send reset link");
  await text(recoveryMessage);
  await page.goto(mock.recoveryEmails.get(emailFor("recovery-admin")));
  await button("Continue");
  await at("/reset-password");
  for (const code of ["000000", "123456"]) {
    await page.getByLabel("Authenticator code").fill(code);
    await page.locator("#password").fill(newPassword);
    await page.locator("#confirmPassword").fill(newPassword);
    await button("Update password");
    if (code === "000000") {
      await text("The code could not be verified.");
      assert.equal(mock.accounts.get(emailFor("recovery-admin")).password, password);
    }
  }
  await at("/login");
  await text("Your password was updated.");
  assert.equal(mock.accounts.get(emailFor("recovery-admin")).password, newPassword);
  assert.equal(mock.accounts.get(emailFor("recovery-admin")).user.factors[0].status, "verified");
  console.log("PASS: mocked browser Auth, Applicant profile edits and completion, and private resume upload, replacement, download and removal");
  await runEmployerScenarios({ page, base, mock, open, at, text, button, logIn, logOut });
} catch (error) {
  console.error(logs.slice(-4500));
  throw error;
} finally {
  await browser?.close();
  if (dev.exitCode === null) {
    const exited = once(dev, "exit");
    if (process.platform === "win32") {
      execFileSync("taskkill.exe", ["/pid", String(dev.pid), "/t", "/f"], { stdio: "ignore" });
    } else {
      dev.kill();
    }
    await exited;
  }
  mock.server.closeAllConnections();
  await new Promise((resolve) => mock.server.close(resolve));
}
