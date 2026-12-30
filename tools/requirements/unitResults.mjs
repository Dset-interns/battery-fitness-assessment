// The results of the last whole run of the unit tests (npm run coverage:gate writes them), so that the check of the
// requirements list does not run every test a second time.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

export const RESULTS = "node_modules/.cache/bfa/unit-results.json";

/**
 * Can these results stand for the code of now? Only when every test file was run, and nothing was changed since.
 * @param {{testResults: unknown[], startTime: number}} json
 * @param {{testFiles: number, newestChange: number}} now ms
 */
export const stillTrue = (json, { testFiles, newestChange }) =>
  json.testResults.length === testFiles && newestChange < json.startTime;

/** @param {string} root @returns {any|null} the results, or null when the tests have to be run */
export function lastResults(root) {
  const file = path.join(root, RESULTS);
  if (!fs.existsSync(file)) return null;
  const git = spawnSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 1 << 26,
  });
  if (git.status !== 0) return null; // no git here: nothing says what was changed
  const files = git.stdout.split("\0").filter(f => f && fs.existsSync(path.join(root, f)));
  const newestChange = Math.max(...files.map(f => fs.statSync(path.join(root, f)).mtimeMs));
  const json = JSON.parse(fs.readFileSync(file, "utf8"));
  const testFiles = files.filter(f => /^tests\/.*\.test\.js$/.test(f)).length;
  return stillTrue(json, { testFiles, newestChange }) ? json : null;
}
