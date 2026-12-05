import { defineConfig } from "@playwright/test";

const host = "http://127.0.0.1:" + (process.env.SMARTHIRE_TEST_PORT ?? "3217");

export default defineConfig({
  testDir: "./tests/playwright",
  reporter: [["list"], ["html", { open: "never" }]],
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: host,
    channel: "chrome",
    headless: process.env.SMARTHIRE_HEADED !== "1",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node tests/playwright/fixture.mjs",
    url: host,
    timeout: 120_000,
  },
});
