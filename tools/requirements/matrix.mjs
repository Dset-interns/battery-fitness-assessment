#!/usr/bin/env node
// Requirements matrix tooling.
//
//   node tools/requirements/matrix.mjs merge <part.json>...   merge drafted rows into
// docs/requirements/requirements.json
//   node tools/requirements/matrix.mjs render                 write docs/requirements/REQUIREMENTS_MATRIX.md from
// requirements.json
//   node tools/requirements/matrix.mjs check                  validate the rows against the repository and the test
// results
//
// docs/requirements/requirements.json is the source of truth; REQUIREMENTS_MATRIX.md is generated from it and `check`
// fails if they differ.
//
// The rule the matrix enforces: a row is "Done" only if every test it names exists and PASSES (Vitest, or a pytest
// function in
// backend/tests), or a reproducible manual check is recorded in docs/test-evidence/. Code locations must exist.
//
// Line citations ("path:line" in a row's `code`): `check` only proves that the line is not past the end of the file.
// It does NOT prove that the
// line still holds the code the row means. Moving or adding code in a file shifts every citation after it, so after
// any change to a cited file,
// re-check the lines of the rows that cite it (grep for the function or code name the row is about) and re-point them
// in the same commit.
// Prefer a file or a function name in the evidence text over a line number when the code is likely to move.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { lastResults } from "./unitResults.mjs";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "../..");
const ROWS = path.join(ROOT, "docs/requirements/requirements.json");
const OUT = path.join(ROOT, "docs/requirements/REQUIREMENTS_MATRIX.md");

/**
 * One row of docs/requirements/requirements.json.
 * @typedef {object} MatrixRow
 * @property {string} id
 * @property {string} source
 * @property {string} clause
 * @property {string} text
 * @property {string} status  one of STATUSES
 * @property {string} evidence
 * @property {string[]} code  "path" or "path:line"
 * @property {string[]} tests  substrings of test titles
 * @property {boolean} secondHand
 * @property {string} tier  blocker, scored, nice or info (see docs/requirements/TIERS.md)
 * @property {string} [manual]  a file under docs/test-evidence/
 */
/** @typedef {Record<string, number>} StatusCounts  count per status */
/**
 * What validateRows needs to know about the repository and the test results.
 * @typedef {object} MatrixContext
 * @property {(p: string) => boolean} exists
 * @property {(p: string) => number | null} lineCount
 * @property {string[]} passedTitles
 * @property {string[]} pytestNames
 * @property {(p: string) => boolean} evidenceExists
 * @property {number} [vitestFailed]
 */

/**
 * Priority tiers (docs/requirements/TIERS.md): what blocks submission, what is scored, what is nice to have; `info`
 * rows (N/A) are not work.
 */
export const TIERS = Object.freeze(["blocker", "scored", "nice", "info"]);
/** @type {Record<string, string>} */
export const TIER_NAMES = Object.freeze({
  blocker: "Blocks submission",
  scored: "Scored features",
  nice: "Nice to have",
  info: "Information (N/A)",
});

/**
 * Counts per status for each tier.
 * @param {MatrixRow[]} rows
 * @returns {Record<string, StatusCounts>}
 */
export function tierTotals(rows) {
  /** @type {Record<string, StatusCounts>} */
  const out = Object.fromEntries(TIERS.map(t => [t, Object.fromEntries(STATUSES.map(s => [s, 0]))]));
  for (const r of rows) if (out[r.tier]) out[r.tier][r.status]++;
  return out;
}

export const STATUSES = Object.freeze(["Done", "Partly", "Missing", "Deferred", "N/A"]);
/** @type {readonly (readonly [string, string])[]} */
const FAMILIES = Object.freeze([
  ["R", "Rulings (C01 to C59)"],
  ["K", "KHOJ handbook, October 2026"],
  ["CN", "Concept Note v3.0 (second-hand)"],
  ["FSR", "Final Submission Requirements (second-hand)"],
  ["U", "Owner checklist of 30 Nov"],
  ["S", "Engineering and testing standards of 1 Dec"],
]);
/** @param {string} id */
export const familyOf = id => (id.startsWith("FSR") ? "FSR" : id.startsWith("CN") ? "CN" : id.split(/[-.]/)[0]);

/**
 * Counts per status, overall and per family.
 * @param {MatrixRow[]} rows
 * @returns {{ all: StatusCounts, by: Record<string, StatusCounts> }}
 */
export function totals(rows) {
  /** @returns {StatusCounts} */
  const zero = () => Object.fromEntries(STATUSES.map(s => [s, 0]));
  const all = zero(),
    by = /** @type {Record<string, StatusCounts>} */ ({});
  for (const r of rows) {
    all[r.status]++;
    (by[familyOf(r.id)] ||= zero())[r.status]++;
  }
  return { all, by };
}

/**
 * Validate the rows. `ctx`: { exists(path) -> bool, lineCount(path) -> number|null, passedTitles: string[],
 * pytestNames: string[], evidenceExists(path) -> bool }.
 * Returns a list of problems (empty when the matrix is sound).
 * @param {MatrixRow[]} rows
 * @param {MatrixContext} ctx
 * @returns {string[]}
 */
export function validateRows(rows, ctx) {
  /** @type {string[]} */
  const problems = [];
  const seen = new Set();
  for (const r of rows) {
    const where = `${r.id ?? "(no id)"}`;
    for (const k of /** @type {const} */ (["id", "source", "clause", "text", "status", "evidence"]))
      if (typeof r[k] !== "string" || !r[k].trim()) problems.push(`${where}: missing "${k}"`);
    if (!Array.isArray(r.code) || !Array.isArray(r.tests)) problems.push(`${where}: "code" and "tests" must be arrays`);
    if (typeof r.secondHand !== "boolean") problems.push(`${where}: "secondHand" must be true or false`);
    if (!STATUSES.includes(r.status))
      problems.push(`${where}: status "${r.status}" is not one of ${STATUSES.join(", ")}`);
    if (seen.has(r.id)) problems.push(`${where}: duplicate id`);
    seen.add(r.id);
    if (!TIERS.includes(r.tier)) problems.push(`${where}: tier "${r.tier}" is not one of ${TIERS.join(", ")}`);
    else if ((r.tier === "info") !== (r.status === "N/A"))
      problems.push(`${where}: tier info is for N/A rows only (and every N/A row is info)`);
    if (r.secondHand && !/^SECOND-HAND/.test(r.evidence || ""))
      problems.push(`${where}: a second-hand row's evidence must start with "SECOND-HAND"`);
    for (const c of r.code || []) {
      const [p, line] = c.split(":");
      if (!ctx.exists(p)) problems.push(`${where}: code path does not exist: ${p}`);
      else if (line && /^\d+$/.test(line)) {
        const n = ctx.lineCount(p);
        if (n !== null && +line > n) problems.push(`${where}: ${c} is past the end of the file (${n} lines)`);
      }
    }
    if (r.status === "Done") {
      const manual = r.manual && ctx.evidenceExists(r.manual);
      if (!r.tests.length && !manual)
        problems.push(`${where}: Done needs a passing test or a manual check in docs/test-evidence/`);
      if (r.manual && !ctx.evidenceExists(r.manual))
        problems.push(`${where}: manual evidence file missing: ${r.manual}`);
      for (const t of r.tests) {
        const ok = ctx.passedTitles.some(x => x.includes(t)) || ctx.pytestNames.some(x => x.includes(t));
        if (!ok) problems.push(`${where}: Done, but no passing test contains "${t}"`);
      }
      if (!r.code.length && !/instruction|information|process/i.test(r.evidence))
        problems.push(`${where}: Done but no code location`);
    }
    if (r.status === "Deferred" && !/iphone/i.test(`${r.text} ${r.evidence}`))
      problems.push(`${where}: only the iPhone build may be Deferred`);
  }
  return problems;
}

/** @param {unknown} s */
const esc = s => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
/** @param {string} c */
const link = c => `\`${c}\``;

/** @param {MatrixRow[]} rows */
export function renderMarkdown(rows) {
  const t = totals(rows),
    n = rows.length,
    second = rows.filter(r => r.secondHand).length;
  /** @param {StatusCounts} o */
  const line = o => STATUSES.map(s => `${s} ${o[s]}`).join(" · ");
  /** @type {string[]} */
  const out = [];
  out.push(
    "# Requirements matrix",
    "",
    "GENERATED from `docs/requirements/requirements.json` by `tools/requirements/matrix.mjs render`. Do not edit this file by hand: edit the rows, then run `npm run matrix`.",
    "",
    "**Rule:** a row is *Done* only if every test it names exists and passes, or a reproducible manual check is recorded in `docs/test-evidence/`. " +
      "`npm run matrix:check` enforces it. *Partly* says what is missing. *Deferred* is used only for the iPhone build. *N/A* is information with nothing to build.",
    "",
    `**${n} rows. ${line(t.all)}.** ${second} rows come from the Concept Note or the FSR, which are not on the build machine: they are marked **second-hand** and must be re-checked against the documents.`,
    "",
    "| Source | Done | Partly | Missing | Deferred | N/A |",
    "|---|---|---|---|---|---|",
  );
  for (const [f, name] of FAMILIES) if (t.by[f]) out.push(`| ${name} | ${STATUSES.map(s => t.by[f][s]).join(" | ")} |`);
  out.push(
    "",
    "### By priority (rules in `docs/requirements/TIERS.md`)",
    "",
    "| Tier | Done | Partly | Missing | Deferred | N/A |",
    "|---|---|---|---|---|---|",
  );
  const tt = tierTotals(rows);
  for (const k of TIERS) out.push(`| ${TIER_NAMES[k]} | ${STATUSES.map(s => tt[k][s]).join(" | ")} |`);
  out.push("");
  for (const [f, name] of FAMILIES) {
    const rs = rows.filter(r => familyOf(r.id) === f);
    if (!rs.length) continue;
    out.push(
      `## ${name}`,
      "",
      "| ID | Tier | Source and clause | Requirement | Code | Tests | Status | Evidence or reason |",
      "|---|---|---|---|---|---|---|---|",
    );
    for (const r of rs)
      out.push(
        `| ${r.id} | ${r.tier} | ${esc(r.source)}: ${esc(r.clause)}${r.secondHand ? " *(2nd-hand)*" : ""} | ${esc(r.text)} | ${(r.code || []).map(link).join("<br>")} | ${(r.tests || []).map(x => esc(x)).join("<br>")}${r.manual ? `<br>manual: ${link(r.manual)}` : ""} | **${r.status}** | ${esc(r.evidence)} |`,
      );
    out.push("");
  }
  return out.join("\n");
}

/** Titles of Vitest tests that passed, from `vitest run --reporter=json`. */
/**
 * @typedef {object} VitestJson
 * @property {{ assertionResults: { status: string, fullName: string }[] }[]} testResults
 * @property {number} [numFailedTests]
 */
/** @param {VitestJson} json */
export const passedTitles = json =>
  json.testResults.flatMap(f => f.assertionResults.filter(a => a.status === "passed").map(a => a.fullName));
/** Names of pytest test functions in a test file's text. */
/** @param {string} text */
export const pytestNamesOf = text => [...text.matchAll(/^def (test_\w+)/gm)].map(m => m[1]);

/** @returns {VitestJson} */
function runUnitTests() {
  // Vitest is started with the node that runs this file, not through `npx`: on Windows npx is npx.cmd, which cannot
  // be started without a shell.
  const run = spawnSync(
    process.execPath,
    [path.join(ROOT, "node_modules/vitest/vitest.mjs"), "run", "--reporter=json"],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 },
  );
  if (run.error || typeof run.stdout !== "string")
    throw new Error("could not start Vitest: " + String(run.error && run.error.message));
  try {
    return JSON.parse(run.stdout.slice(run.stdout.indexOf("{")));
  } catch {
    throw new Error("could not read the Vitest results: " + run.stderr.slice(0, 300));
  }
}

/** @returns {MatrixContext} */
function loadContext() {
  const json = /** @type {VitestJson} */ (lastResults(ROOT) ?? runUnitTests());
  const pyDir = path.join(ROOT, "backend/tests");
  const pytestNames = fs.existsSync(pyDir)
    ? fs
        .readdirSync(pyDir)
        .filter(f => f.endsWith(".py"))
        .flatMap(f => pytestNamesOf(fs.readFileSync(path.join(pyDir, f), "utf8")))
    : [];
  return {
    exists: p => fs.existsSync(path.join(ROOT, p)),
    lineCount: p => {
      try {
        return fs.readFileSync(path.join(ROOT, p), "utf8").split("\n").length;
      } catch {
        return null;
      }
    },
    passedTitles: passedTitles(json),
    pytestNames,
    evidenceExists: p => p.startsWith("docs/test-evidence/") && fs.existsSync(path.join(ROOT, p)),
    vitestFailed: json.numFailedTests,
  };
}

/** @param {string} id */
const rank = id => {
  const f = familyOf(id);
  return FAMILIES.findIndex(x => x[0] === f);
};
/** @param {string} a @param {string} b */
const natural = (a, b) => a.localeCompare(b, "en", { numeric: true });
/** @param {MatrixRow[]} rows */
export const sortRows = rows => [...rows].sort((a, b) => rank(a.id) - rank(b.id) || natural(a.id, b.id));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === "merge") {
    /** @type {MatrixRow[]} */
    const rows = args.flatMap(f => JSON.parse(fs.readFileSync(f, "utf8")));
    fs.writeFileSync(ROWS, JSON.stringify(sortRows(rows), null, 1) + "\n");
    console.log("merged", rows.length, "rows into docs/requirements/requirements.json");
  } else if (cmd === "render") {
    const rows = /** @type {MatrixRow[]} */ (JSON.parse(fs.readFileSync(ROWS, "utf8")));
    fs.writeFileSync(OUT, renderMarkdown(rows) + "\n");
    console.log("wrote docs/requirements/REQUIREMENTS_MATRIX.md,", rows.length, "rows");
  } else if (cmd === "check") {
    const rows = /** @type {MatrixRow[]} */ (JSON.parse(fs.readFileSync(ROWS, "utf8"))),
      ctx = loadContext(),
      problems = validateRows(rows, ctx);
    if (ctx.vitestFailed)
      problems.push(`${ctx.vitestFailed} Vitest test(s) failed: the matrix cannot be trusted while the tests are red`);
    const fresh = renderMarkdown(rows) + "\n";
    if (!fs.existsSync(OUT) || fs.readFileSync(OUT, "utf8") !== fresh)
      problems.push("docs/requirements/REQUIREMENTS_MATRIX.md is out of date: run npm run matrix");
    const t = totals(rows).all;
    console.log(`matrix: ${rows.length} rows | ${STATUSES.map(s => `${s} ${t[s]}`).join(" | ")}`);
    if (problems.length) {
      console.error(`\n${problems.length} problem(s):\n - ` + problems.slice(0, 60).join("\n - "));
      process.exit(1);
    }
    console.log("matrix check passed");
  } else if (cmd === "report") {
    // The daily three-level report: counts per tier, then every open row of the tier that blocks submission.
    const rows = /** @type {MatrixRow[]} */ (JSON.parse(fs.readFileSync(ROWS, "utf8"))),
      tt = tierTotals(rows);
    for (const k of TIERS)
      console.log(`${TIER_NAMES[k].padEnd(20)} ${STATUSES.map(st => `${st} ${tt[k][st]}`).join(" · ")}`);
    const open = rows.filter(r => r.tier === "blocker" && r.status !== "Done");
    console.log(`\nOpen rows that block submission (${open.length}):`);
    for (const r of open) console.log(`  ${r.id.padEnd(16)} ${r.status.padEnd(9)} ${r.text.slice(0, 110)}`);
  } else {
    console.error("usage: matrix.mjs merge|render|check|report");
    process.exit(2);
  }
}
