import { test, expect } from "@playwright/test";

test("AUTH-01 Chrome renders sign-in and preserves email after a rejected password", async ({ page, browser }, testInfo) => {
  const issues = [];
  page.on("pageerror", () => issues.push("JavaScript runtime error"));
  page.on("requestfailed", (request) => {
    if (request.failure()?.errorText !== "net::ERR_ABORTED") issues.push(new URL(request.url()).pathname);
  });
  await page.goto("/login");
  await page.getByLabel("Email address").fill("fictional@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Wrong-password1!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Sign-in failed" })).toBeVisible();
  await expect(page.getByLabel("Email address")).toHaveValue("fictional@example.test");
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
  await testInfo.attach("Chrome fixture", { body: JSON.stringify({ chrome: browser.version(), url: page.url(), viewport: page.viewportSize(), time: new Date().toISOString(), issues }), contentType: "application/json" });
  await testInfo.attach("Sign-in screenshot", { body: await page.screenshot(), contentType: "image/png" });
  expect(issues).toEqual([]);
});

test("QUEUE-01 scheduled worker rejects unsigned requests", async ({ request }) => {
  const response = await request.post("/api/screening/queue");
  expect(response.status()).toBe(401);
  expect(response.headers()["cache-control"]).toContain("no-store");
});

test("PERF-01 local Chrome navigation sample", async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const started = performance.now();
  const samples = [];
  for (const path of ["/jobs", "/jobs?q=analyst", "/login"]) {
    const times = [];
    let errors = 0;
    await page.goto(path);
    for (let index = 0; index < 10; index++) {
      const response = await page.goto(path);
      if (!response?.ok()) errors++;
      times.push(await page.evaluate(() => performance.getEntriesByType("navigation")[0].duration));
    }
    times.sort((a, b) => a - b);
    samples.push({ path, requests: times.length, concurrency: 1, medianMs: (times[4] + times[5]) / 2, p95Ms: times[9], errors });
  }
  const evidence = { durationMs: Math.round(performance.now() - started), samples };
  console.log(JSON.stringify(evidence));
  await testInfo.attach("Local fixture navigation timings", { body: JSON.stringify(evidence), contentType: "application/json" });
  expect(samples.every(({ errors }) => errors === 0)).toBe(true);
});
