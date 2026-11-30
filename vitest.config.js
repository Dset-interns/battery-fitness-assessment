import { defineConfig } from "vitest/config";

// One command runs every test:  npm test        (coverage:  npm run coverage)
// Tests live in tests/. Coverage is measured on the measurement modules in src/ once the logic is extracted from index.html (task A1).
export default defineConfig({
  test: {
    include: ["tests/**/*.test.js"],
    environment: "node",
    testTimeout: 20000,
  },
  coverage: {
    provider: "v8",
    include: ["src/**/*.js"],
    reporter: ["text-summary", "html"],
  },
});
