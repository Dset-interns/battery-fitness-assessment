import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { PORT } from "./port.mjs";

// The system Google Chrome is used (no browser download). Three tests at a time: each has its own browser window and
// storage; more would starve the ones that record in real time. No retries: a test must pass each time.
const ALONE = "**/sprint-30m.spec.mjs";

export default defineConfig({
  testDir: "./tests",
  workers: 3,
  retries: 0,
  fullyParallel: true,
  reporter: "list",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  webServer: {
    command: "node e2e/server.mjs",
    url: `http://127.0.0.1:${PORT}/index.html`,
    reuseExistingServer: false,
    timeout: 15_000,
    cwd: fileURLToPath(new URL("..", import.meta.url)),
  },
  // The 30 m run is compared with the true time of its clip: it needs the computer to itself (npm run e2e runs it last).
  projects: [
    { name: "together", testIgnore: ALONE },
    { name: "alone", testMatch: ALONE, workers: 1 },
  ],
  use: {
    channel: "chrome",
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 412, height: 860 },
    serviceWorkers: "allow",
    trace: "off",
  },
});
