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

for (const path of ["/jobs", "/jobs?q=analyst", "/login"]) {
  test(`PERF-01 local Chrome navigation sample for ${path}`, async ({ page }, testInfo) => {
    test.skip(process.env.SMARTHIRE_TEST_PRODUCTION_BUILD !== "1", "Build SmartHire and enable the production-build fixture for timing.");
    test.setTimeout(120_000);
    const started = performance.now();
    const times = [];
    let errors = 0;
    await page.goto(path, { waitUntil: "domcontentloaded" });
    for (let index = 0; index < 3; index++) {
      const response = await page.goto(path, { waitUntil: "domcontentloaded" });
      if (!response?.ok()) errors++;
      times.push(await page.evaluate(() => performance.getEntriesByType("navigation")[0].domContentLoadedEventStart));
    }
    times.sort((a, b) => a - b);
    const evidence = { path, requests: times.length, concurrency: 1, medianMs: times[1], maxMs: times[2], errors, durationMs: Math.round(performance.now() - started) };
    console.log(JSON.stringify(evidence));
    await testInfo.attach("Local fixture navigation timings", { body: JSON.stringify(evidence), contentType: "application/json" });
    expect(errors).toBe(0);
  });
}
