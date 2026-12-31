// The quick check after a change (npm run check): finds the files changed since the last commit and runs only the tests
// that use them, plus the ones that read the app's code as text, which no import leads to. Not a full check: that is
// npm run verify.
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const VITEST = "node_modules/vitest/vitest.mjs";
const ESLINT = "node_modules/eslint/bin/eslint.js";
const TAIL_LINES = 40;

/**
 * What to run for these changed files. @param {string[]} changed @param {string[]} readers  tests that read code as text
 * @returns {Array<{name: string, args: string[]}>}
 */
export function plan(changed, readers) {
  const code = changed.filter(f => /\.m?js$/.test(f));
  const linked = code.filter(f => /^(web\/src|web\/debug|tests|tools|planned)\//.test(f));
  const steps = [];
  if (code.length) steps.push({ name: "code style", args: [ESLINT, "--no-warn-ignored", ...code] });
  if (linked.length)
    steps.push({
      name: "tests of the changed files",
      args: [VITEST, "related", "--run", "--passWithNoTests", ...linked],
    });
  if (changed.some(f => f.startsWith("web/")))
    steps.push({ name: "order and wiring", args: [VITEST, "run", ...readers] });
  return steps;
}

/** @param {string[]} args @returns {string[]} */
const git = args => {
  const r = spawnSync("git", args, { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.split("\0").filter(Boolean);
};

/** The unit tests that read the app's files as text, and the ones that keep its order. */
const textReaders = () =>
  git(["ls-files", "-co", "--exclude-standard", "-z", "tests"])
    .filter(f => f.endsWith(".test.js") && fs.existsSync(f))
    .filter(
      f =>
        /helpers\/(source|legacy)\.js"/.test(fs.readFileSync(f, "utf8")) || /\/(structure|looks|buildFiles)\./.test(f),
    );

/** @param {{name: string, args: string[]}} step @returns {Promise<boolean>} */
const run = ({ name, args }) =>
  new Promise(done => {
    const t0 = Date.now();
    let out = "";
    const child = spawn(process.execPath, args);
    for (const s of [child.stdout, child.stderr]) s.on("data", d => (out += d));
    child.on("close", code => {
      const count = /Tests .*/.exec(out.replace(/\x1b\[[0-9;]*m/g, ""))?.[0] ?? "";
      console.log(`${code === 0 ? "ok  " : "FAIL"}  ${name}  ${Math.round((Date.now() - t0) / 1000)} s  ${count}`);
      if (code !== 0) console.log(out.trimEnd().split("\n").slice(-TAIL_LINES).join("\n"));
      done(code === 0);
    });
  });

async function main() {
  process.chdir(path.resolve(import.meta.dirname, "../.."));
  const changed = [
    ...git(["diff", "HEAD", "--name-only", "--diff-filter=d", "-z"]),
    ...git(["ls-files", "-o", "--exclude-standard", "-z"]),
  ];
  const steps = plan(changed, textReaders());
  if (!steps.length) return console.log(`${changed.length} files changed, nothing to test`);
  console.log(`${changed.length} files changed`);
  const good = (await Promise.all(steps.map(run))).every(Boolean);
  console.log(good ? "\ncheck passed (before a commit: npm run verify)" : "\ncheck FAILED");
  process.exitCode = good ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
