import { defineConfig } from "@playwright/test";

const win = process.platform === "win32";

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  expect: { timeout: 10000 },
  timeout: 120000,
  reporter: "list",
  use: {
    actionTimeout: 10000,
    baseURL: "http://127.0.0.1:5179",
    channel: process.env.TEST_CHANNEL || (win ? "chrome" : undefined),
  },
  projects: [
    { name: "laptop", use: { viewport: { width: 1366, height: 768 } } },
    {
      name: "phone",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
