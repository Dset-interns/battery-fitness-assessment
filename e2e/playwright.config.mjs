import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { PORT } from "./port.mjs";

// The system Google Chrome is used (no browser download). One worker, no retries: the tests must be deterministic.
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  retries: 0,
  fullyParallel: false,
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
  use: {
    channel: "chrome",
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 412, height: 860 },
    serviceWorkers: "allow",
    trace: "off",
  },
});
