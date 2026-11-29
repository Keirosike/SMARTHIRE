import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { once } from "node:events";
import { createAuthMock, emailFor, password } from "./mock-supabase.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve("playwright-core", {
  paths: [process.env.SMARTHIRE_TEST_TOOLS ?? process.cwd()],
}));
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
  const logOut = async () => { await button("Sign out"); await at("/login"); };

  for (const path of ["/applicant", "/employer", "/admin"]) {
    await open(path);
    await at("/login");
  }

  await open("/signup");
  await page.getByRole("button", { name: "Continue with Google" }).waitFor();
  await button("Show passwords");
  await page.locator("#password[type=text]").waitFor();
  await button("Hide passwords");
  await fillRegistration("unmatched-password");
  await button("Create applicant account");
  await text("The passwords must match");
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
  await text("Applicant Dashboard");
  assert.equal(mock.accounts.get(emailFor("applicant")).profile.display_name, "Sample Applicant");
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
  await text("Applicant Dashboard");
  assert.ok(mock.refreshCount() > refreshes);
  await page.reload();
  await text("Applicant Dashboard");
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
  await logIn("suspended");
  await text("This account is suspended.");
  await logIn("missing");
  await text("Your account could not be verified.");
  await logIn("employer");
  await at("/employer");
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
  await text("Applicant Dashboard");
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
  console.log("PASS: mocked browser signup, OTP validation and 60-second resend, Google PKCE and callback errors, role checks, session persistence, refresh, logout and recovery");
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
