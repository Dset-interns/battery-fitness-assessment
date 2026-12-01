import { defineConfig } from "vitest/config";
import path from "node:path";

// One command runs every test:  npm test        (coverage:  npm run coverage)
// Tests live in tests/. The modules live in the web root, ios/iphone-pwa/src/ (import them as @src/...), so the page, the Android
// assets and the Home Screen app all load the same files. Coverage is measured on those modules as the logic is extracted (task A1).
export default defineConfig({
  resolve: { alias: { "@src": path.resolve(import.meta.dirname, "ios/iphone-pwa/src") } },
  test: {
    include: ["tests/**/*.test.js"],
    environment: "node",
    testTimeout: 20000,
    coverage: {
      provider: "v8",
      include: ["ios/iphone-pwa/src/**/*.js"],
      reporter: ["text-summary", "html"],
      // The gate of the engineering standards: at least 90% of lines and 85% of branches in each logic directory. `npm run verify` fails below it.
      // src/integrity and src/sync arrive with block C (signing, storage, sync); the gate is already set for them.
      thresholds: {
        "ios/iphone-pwa/src/measure/**": { lines: 90, branches: 85 },
        "ios/iphone-pwa/src/protocol/**": { lines: 90, branches: 85 },
        "ios/iphone-pwa/src/integrity/**": { lines: 90, branches: 85 },
        "ios/iphone-pwa/src/sync/**": { lines: 90, branches: 85 },
      },
    },
  },
});
