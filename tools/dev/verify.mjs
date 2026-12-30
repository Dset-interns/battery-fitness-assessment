// The full check before a commit (npm run verify). What does not depend on each other runs at the same time; the unit
// tests get the computer to themselves, because some of them measure time. Shows one line for each step, and the end of
// the output of a step that failed.
import { spawn } from "node:child_process";

const GROUPS = [
  ["lint", "types", "hygiene", "backend:ready"],
  ["coverage:gate"],
  ["matrix:check", "backend:types", "backend:contract", "backend:test"],
];
const TAIL_LINES = 40;

/** @param {string} step @returns {Promise<boolean>} */
const run = step =>
  new Promise(done => {
    const t0 = Date.now();
    let out = "";
    const child = spawn(`npm run --silent ${step}`, { shell: true });
    for (const s of [child.stdout, child.stderr]) s.on("data", d => (out += d));
    child.on("close", code => {
      console.log(`${code === 0 ? "ok  " : "FAIL"}  ${step}  ${Math.round((Date.now() - t0) / 1000)} s`);
      if (code !== 0) console.log(out.trimEnd().split("\n").slice(-TAIL_LINES).join("\n"));
      done(code === 0);
    });
  });

let good = true;
for (const steps of GROUPS) good = (await Promise.all(steps.map(run))).every(Boolean) && good;
console.log(good ? "\nverify passed" : "\nverify FAILED");
process.exitCode = good ? 0 : 1;
