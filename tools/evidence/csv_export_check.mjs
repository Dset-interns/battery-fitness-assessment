#!/usr/bin/env node
// Reproducible manual check of the pilot files: seeds the page with two synthetic athletes (made-up names and
// results), presses the two
// export buttons on the roster screen, reads the downloaded files and checks them: header, one row per attempt, no
// name or school, the
// two files join, and tools/validation/agreement.mjs can read them. No camera, no footage.
//
//   npm run evidence:csv
//
// Output is recorded in docs/test-evidence/CSV-001.md.
import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseCsv } from "../../web/src/report/csv.js";
import { RESULT_COLUMNS, REFERENCE_COLUMNS } from "../../web/src/report/pilotCsv.js";
import { join, agreement } from "../validation/agreement.mjs";

const WEB = path.resolve(import.meta.dirname, "../../web");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const lang = process.argv.includes("--hi") ? "hi" : "en";
/** @type {Record<string, string>} */
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".png": "image/png",
};
const server = http
  .createServer((req, res) => {
    const f = path.join(WEB, decodeURIComponent(new URL(/** @type {string} */ (req.url), "http://x").pathname));
    if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" });
    res.end(fs.readFileSync(f));
  })
  .listen(0);
const base = `http://localhost:${/** @type {import("node:net").AddressInfo} */ (server.address()).port}`;
/** @param {number} ms */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bfa-csv-"));

// headless "new" is a valid value for Chrome's new headless mode; the types only list true, false and "shell"
const b = await puppeteer.launch({
  executablePath: CHROME,
  headless: /** @type {boolean} */ (/** @type {unknown} */ ("new")),
  args: ["--no-sandbox"],
});
const p = await b.newPage();
await p.setViewport({ width: 412, height: 860 });
/** @type {string[]} */
const errs = [];
p.on("pageerror", e => errs.push("PAGEERROR " + (e instanceof Error ? e.message : String(e))));
p.on("console", m => {
  if (m.type() === "error" && !/404/.test(m.text())) errs.push("console.error " + m.text().slice(0, 160));
});
await p.setBypassServiceWorker(true);
const cdp = await p.createCDPSession();
await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dir });
await p.goto(base + "/index.html", { waitUntil: "load" });
const consent = {
  v: 2,
  at: Date.now(),
  signer: "x",
  rel: "self",
  minor: false,
  items: { assess: true, video: true, data: true, parent_height: false, location: false },
};
const A = [
  { id: 1733050000123, name: "Madeup Namea", age: 16, gender: "M", school: "Madeup School A", consent },
  { id: 1733050000456, name: "Madeup Nameb", age: 11, gender: "F", school: "Madeup School B", consent },
];
/** @param {number} v @param {string} unit @param {string} [conf] @param {boolean} [valid] @param {string} [method] */
const res = (v, unit, conf = "GREEN", valid = true, method = "AI") => ({
  valid,
  value: valid ? v : null,
  unit,
  confidence: conf,
  ...(valid
    ? {
        method: { code: "METHOD_SITUPS", params: { windowSec: 45, counted: v, reps: v, kneeDeg: 80 } },
        reasons: conf === "GREEN" ? [] : [{ code: "KNEE_OVER", params: { kneeDeg: 95, limit: 90 } }],
        audit: [],
      }
    : { method: null, reasons: [{ code: "SITUP_ALL_FOULED", params: { reps: 3 } }], rejectKind: "foul", audit: [] }),
  meta: { fps: 30, frames: 900, usableFrames: 880, build: "test" },
});
const results = {
  [`${A[0].id}:sit_ups`]: {
    ...res(22, "reps", "AMBER"),
    attemptsHistory: [res(0, "reps", "RED", false, "AI"), res(22, "reps", "AMBER")],
  },
  [`${A[0].id}:height`]: { ...res(150.2, "cm"), attemptsHistory: [res(150.2, "cm")] },
  [`${A[1].id}:sprint_30m`]: { ...res(6.12, "s"), attemptsHistory: [res(6.12, "s")] },
};
const today = new Date().toISOString().slice(0, 10);
await p.evaluate(
  (l, ath, r, d) =>
    localStorage.setItem(
      "sai_ios_state_v5",
      JSON.stringify({
        resultSchema: 2,
        lang: l,
        route: "roster",
        sequencing: "ATHLETE_WISE",
        cameraDistanceM: 2.5,
        lastRefCm: 29.7,
        boxZeroCm: 23,
        calib: {},
        assessor: "Test Assessor",
        athletes: ath,
        selectedAthleteId: ath[0].id,
        selectedTestKey: "sit_ups",
        results: r,
        session: { mode: "COACH", athleteIds: ath.map(a => a.id), date: d },
      }),
    ),
  lang,
  A,
  results,
  today,
);
await p.reload({ waitUntil: "load" });
await sleep(1000);
for (const act of ["csvresults", "csvreference"]) {
  await p.evaluate(a => /** @type {HTMLElement} */ (document.querySelector(`[data-act="${a}"]`)).click(), act);
  await sleep(800);
}
const files = fs.readdirSync(dir).sort();
/** @param {string} pre */
const read = pre => {
  const f = files.find(x => x.startsWith(pre));
  return f ? fs.readFileSync(path.join(dir, f), "utf8") : null;
};
const resultsText = read("bfa_pilot_results_"),
  refText = read("bfa_reference_template_");
const rRows = resultsText ? parseCsv(resultsText) : [],
  fRows = refText ? parseCsv(refText) : [];
const all = (resultsText || "") + (refText || "");
const filled = fRows.map(r => ({
  ...r,
  reference_value: /** @type {Record<string, string>} */ ({
    height: "150.0",
    sprint_30m: "6.30",
    sit_ups: r.attempt_no === "2" ? "22" : "0",
  })[r.test_key],
})); // the three test keys of the seeded results
const { pairs, problems } = join(rRows, filled);
const checks = {
  twoFilesDownloaded: files.length === 2,
  resultsHeader: resultsText?.replace(/^\uFEFF/, "").split("\r\n")[0] === RESULT_COLUMNS.join(","),
  referenceHeader: refText?.replace(/^\uFEFF/, "").split("\r\n")[0] === REFERENCE_COLUMNS.join(","),
  fourAttemptRows: rRows.length === 4 && fRows.length === 4,
  noNamesOrSchools: !/Madeup/.test(all),
  startsWithByteOrderMark: resultsText?.charCodeAt(0) === 0xfeff,
  filesJoinWithoutProblems: problems.length === 0 && pairs.length === 4,
  agreementReadsThem: agreement(pairs).height?.bias === 0.2,
  noPageErrors: errs.length === 0,
};
console.log(
  JSON.stringify(
    {
      language: lang,
      files,
      resultsFile: resultsText?.replace(/﻿/, "").split("\r\n"),
      referenceFile: refText?.replace(/﻿/, "").split("\r\n"),
      problems,
      checks,
      errors: errs,
    },
    null,
    1,
  ),
);
fs.rmSync(dir, { recursive: true, force: true });
await b.close();
server.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
