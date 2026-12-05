import { chromium, expect } from "@playwright/test";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const input = process.env.SMARTHIRE_APPROVED_PREVIEW_URL;
const preview = input && new URL(input);
if (!preview || preview.protocol !== "https:" || !preview.hostname.endsWith(".vercel.app")
  || preview.hostname === "smarthire-ph.vercel.app" || preview.pathname !== "/" || preview.search || preview.hash || preview.username || preview.password) {
  throw new Error("Set SMARTHIRE_APPROVED_PREVIEW_URL to the approved isolated Vercel Preview origin.");
}

const browser = await chromium.launch({ channel: "chrome", headless: false });
const terminal = createInterface({ input: stdin, output: stdout });
try {
  console.log(JSON.stringify({ origin: preview.origin, chrome: browser.version(), started: new Date().toISOString() }));
  for (const [role, path, heading] of [["Applicant", "/applicant", "Applicant dashboard"],
    ["Employer", "/employer", "Employer Dashboard"], ["Admin", "/admin", "Admin Dashboard"]]) {
    const context = await browser.newContext({ baseURL: preview.origin });
    try {
      const page = await context.newPage();
      await page.goto(path);
      await terminal.question(`Use the authorized fictional ${role} account in Chrome. Complete any sign-in, onboarding or MFA, then press Enter here. `);
      await page.goto(path);
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible({ timeout: 20_000 });
      console.log(JSON.stringify({ role, path, result: "workspace visible", time: new Date().toISOString() }));
    } finally {
      await context.close();
    }
  }
} finally {
  terminal.close();
  await browser.close();
}
