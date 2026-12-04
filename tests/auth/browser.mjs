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

  for (const path of ["/applicant", "/employer", "/admin"]) {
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
  await at("/verify-email");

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
  await at("/applicant");
  await text("Applicant dashboard");
  assert.equal(mock.accounts.get(emailFor("applicant")).profile.display_name, "Sample Applicant");
  await page.getByRole("link", { name: "Open profile" }).click();
  await page.getByRole("link", { name: "Guided setup" }).click();
  await at("/applicant/profile/setup");
  const completion = (score) => page.locator(`progress[value="${score}"]`).waitFor();
  const profileNavigation = page.getByRole("navigation", { name: "Applicant profile sections" });
  const openSection = (section) => profileNavigation.locator(`a[href="#${section}"]`).click();
  await completion(0);
  assert.equal(await profileNavigation.locator('[aria-disabled="true"]').count(), 4);
  await page.evaluate(() => { window.location.hash = "resume"; });
  await page.waitForURL((url) => url.hash === "#personal");
  await page.setViewportSize({ width: 390, height: 780 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByLabel("Professional headline").fill("Junior developer");
  await page.getByLabel("City or region").fill("Manila");
  await button("Save personal information");
  await completion(20);
  await page.locator("#education").waitFor();
  assert.equal(await page.locator("#personal").isVisible(), false);
  assert.equal(await profileNavigation.locator('[href="#education"]').getAttribute("aria-current"), "step");
  for (const entry of [
    { section: "education", next: "experience", action: "education", fields: { institution: "City University", credential: "BS IT", start_date: "2024-08-01" } },
    { section: "experience", next: "skills", action: "experience", fields: { employer: "Sample Studio", job_title: "Intern", start_date: "2025-06-01" } },
    { section: "skills", next: "resume", action: "skill", fields: { name: "TypeScript" } },
  ]) {
    const section = page.locator(`#${entry.section}`);
    if (entry.section === "experience") {
      await section.getByRole("button", { name: "I don’t have work experience yet" }).click();
      await page.locator("#skills").waitFor();
      assert.equal(mock.accounts.get(emailFor("applicant")).details.no_work_experience, true);
      await openSection("experience");
      await section.getByRole("button", { name: "Undo no-experience choice" }).waitFor();
      await section.locator("summary").filter({ hasText: `Add ${entry.action}` }).click();
    } else if (entry.section === "skills") {
      await section.getByText("Communication", { exact: true }).click();
      await section.getByText("Microsoft Excel", { exact: true }).click();
      await section.getByRole("button", { name: "Add selected skills" }).click();
      await page.locator("#resume").waitFor();
      await openSection("skills");
    }
    const entryForm = section.locator("form").filter({ has: page.getByRole("button", { name: `Add ${entry.action}`, exact: true }) });
    await entryForm.locator(`[name="${Object.keys(entry.fields)[0]}"]`).waitFor();
    for (const [field, value] of Object.entries(entry.fields)) await entryForm.locator(`[name="${field}"]`).fill(value);
    if (entry.section === "education") {
      await section.locator('[name="end_date"]').fill("2023-08-01");
      await section.getByRole("button", { name: "Add education", exact: true }).click();
      await section.getByText("End date must be on or after the start date.", { exact: true }).waitFor();
      await completion(20);
      assert.equal(await section.locator('[name="institution"]').inputValue(), entry.fields.institution);
      await section.locator('[name="end_date"]').fill("");
    }
    await section.getByRole("button", { name: `Add ${entry.action}`, exact: true }).click();
    if (entry.section === "experience") {
      await section.getByText("Saved.", { exact: true }).waitFor();
      assert.equal(mock.accounts.get(emailFor("applicant")).details.no_work_experience, false);
      await openSection("skills");
    } else if (entry.section === "skills") {
      await section.getByText("Saved.", { exact: true }).waitFor();
    } else {
      await page.locator(`#${entry.next}`).waitFor();
    }
  }
  await completion(80);
  await openSection("skills");
  await page.locator("#skills summary").filter({ hasText: "TypeScript" }).click();
  await page.locator("#skills details").filter({ hasText: "TypeScript" }).locator('[name="name"]').fill("JavaScript");
  await page.locator("#skills").getByRole("button", { name: "Save changes" }).click();
  await page.locator("#skills summary").filter({ hasText: "JavaScript" }).waitFor();

  await page.getByRole("link", { name: "Continue to Resume" }).click();
  await page.goBack();
  await page.locator("#skills").waitFor();
  await page.goForward();
  await page.locator("#resume").waitFor();
  await page.reload();
  const resume = page.locator("#resume");
  await resume.waitFor();
  assert.equal((await page.request.post(base + "/applicant/resume", {
    headers: { origin: base, "content-type": "application/pdf" }, data: Buffer.from("not a PDF"),
  })).status(), 422);
  assert.equal((await page.request.post(base + "/applicant/resume", {
    headers: { origin: base, "content-type": "application/pdf" }, data: Buffer.alloc(5 * 1024 * 1024 + 1),
  })).status(), 413);
  for (const [index, label] of ["Upload resume", "Replace resume"].entries()) {
    const pdf = await PDFDocument.create();
    pdf.addPage([600, 800 + index]);
    const bytes = Buffer.from(await pdf.save());
    await resume.locator('input[type="file"]').setInputFiles({ name: "resume.pdf", mimeType: "application/pdf", buffer: bytes });
    await resume.getByRole("button", { name: label }).click();
    await completion(100);
    await text("Profile setup complete");
    await resume.getByText("Resume saved.", { exact: true }).waitFor();
    const downloaded = await page.request.get(base + "/applicant/resume");
    assert.equal(downloaded.status(), 200);
    assert.deepEqual(await downloaded.body(), bytes);
  }
  await resume.getByRole("button", { name: "Remove resume" }).click();
  await page.getByRole("dialog", { name: "Remove your resume?" }).getByRole("button", { name: "Remove resume" }).click();
  await completion(80);
  assert.equal((await page.request.get(base + "/applicant/resume")).status(), 404);
  await openSection("skills");
  await page.locator("#skills summary").filter({ hasText: "JavaScript" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("#skills").getByRole("button", { name: "Remove entry" }).click();
  await page.locator("#skills summary").filter({ hasText: "JavaScript" }).waitFor({ state: "detached" });
  await completion(80);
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
  await at("/applicant");
  assert.equal(mock.accounts.get(emailFor("google-new")).profile.role, "applicant");
  await page.reload();
  await text("Applicant dashboard");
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
