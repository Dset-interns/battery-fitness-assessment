import { defineConfig } from "vitest/config";
import fs from "node:fs";
import path from "node:path";

const GATED = ["tests", "scoring", "vision", "protocol", "integrity", "sync"];

/**
 * These read a video or draw a picture, which the unit tests cannot do in full: the simulated athletes and the browser
 * tests cover them. They never counted; nothing may be added here to get past the gate.
 */
const NOT_GATED = [
  ...["guide", "pictures", "read", "setup"].map(f => `ball-throw/${f}.js`),
  ...["pictures", "read"].map(f => `broad-jump/${f}.js`),
  ...["guide", "read"].map(f => `sit-reach/${f}.js`),
  ...["pictures", "read"].map(f => `sit-ups/${f}.js`),
  ...["height/read.js", "vertical-jump/pictures.js", "shared/setupSheet.js", "upright.js", "sheet/a4FaintWorker.js"],
];

/** One pattern for all type-checked files of a folder. @param {string} dir */
function pureFiles(dir) {
  const root = path.resolve(import.meta.dirname, "web/src", dir);
  const files = fs
    .readdirSync(root, { recursive: true })
    .map(f => String(f).split(path.sep).join("/"))
    .filter(f => f.endsWith(".js") && !NOT_GATED.includes(f))
    .filter(f => !fs.readFileSync(path.join(root, f), "utf8").startsWith("// @ts-nocheck"));
  return `web/src/${dir}/{${files.join(",")}}`;
}

// One command runs every test:  npm test        (coverage:  npm run coverage)
// Tests live in tests/. The modules live in web/src/ (import them as @src/...), so the page, the Android
// assets and the Home Screen app all load the same files. Coverage is measured on those modules as the logic is extracted (task A1).
export default defineConfig({
  resolve: {
    alias: {
      "@src": path.resolve(import.meta.dirname, "web/src"),
    },
  },
  test: {
    include: ["tests/**/*.test.js"],
    environment: "node",
    testTimeout: 60000, // only ends a test that hangs: measuring the coverage makes the long ones four times slower
    // The files of one worker share its process: a clean process for each of 200 files took longer than the tests. So a
    // test that changes a global object puts it back. Check: npx vitest run --sequence.shuffle.files
    isolate: false,
    maxWorkers: "40%", // all cores at once starves the tests that measure time, and is not faster
    coverage: {
      provider: "v8",
      include: ["web/src/**/*.js"],
      reporter: ["text-summary", "html"],
      // The gate of the engineering standards: at least 90% of lines and 85% of branches in every folder with rules or maths.
      // Page code (files that start with `// @ts-nocheck`) is checked in the browser tests instead and does not count here.
      thresholds: Object.fromEntries(GATED.map(dir => [pureFiles(dir), { lines: 90, branches: 85 }])),
    },
  },
});
