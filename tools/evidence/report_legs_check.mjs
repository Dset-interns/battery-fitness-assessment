#!/usr/bin/env node
// Reproducible manual check that the report card and the PDF show the four shuttle legs and the total, in English and
// in Hindi (owner decision 2 Dec).
// A shuttle result with four known legs is stored in the page's state; the report screen and the printed page (the
// PDF's content) are read.
// No camera and no person: text only.
//
//   npm run evidence:legs          (and -- --hi)
//
// Output is recorded in docs/test-evidence/LEGS-001.md.
import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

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
// The PDF is now made from the report's markup (a page image per A4 page, src/report/pdf.js), so the markup is read
// as it is handed to the picture maker; print is
// still replaced, to prove the print screen is NOT used when the PDF is made.
await p.evaluateOnNewDocument(() => {
  const w = /** @type {any} */ (window);
  w.print = () => {
    w.__printed = true;
  };
  w.__markup = [];
  const real = DOMParser.prototype.parseFromString;
  DOMParser.prototype.parseFromString = function (str, type) {
    if (type === "text/html" && /class="page"/.test(String(str))) w.__markup.push(String(str));
    return real.call(this, str, type);
  };
});
await p.goto(base + "/index.html", { waitUntil: "load" });
const LEGS = [2.7, 2.71, 2.69, 2.73];
await p.evaluate(
  (l, legs) =>
    localStorage.setItem(
      "sai_ios_state_v5",
      JSON.stringify({
        resultSchema: 2,
        lang: l,
        route: "report",
        sequencing: "ATHLETE_WISE",
        cameraDistanceM: 2.5,
        lastRefCm: 29.7,
        boxZeroCm: 23,
        calib: {},
        assessor: "Test Assessor",
        athletes: [
          {
            id: 1,
            name: "Sample Athlete",
            age: 16,
            gender: "M",
            consent: {
              v: 2,
              at: Date.now(),
              signer: "Sample Athlete",
              rel: "self",
              minor: false,
              items: { assess: true, video: true, data: true, parent_height: false, location: false },
            },
          },
        ],
        selectedAthleteId: 1,
        selectedTestKey: "shuttle_run",
        session: { mode: "COACH", athleteIds: [1], startedAt: Date.now(), date: new Date().toISOString().slice(0, 10) },
        results: {
          "1:shuttle_run": {
            valid: true,
            value: 10.83,
            unit: "s",
            confidence: "AMBER",
            reasons: [{ code: "SHUTTLE_LINES_UNVERIFIED" }],
            method: { code: "METHOD_SHUTTLE_TORSO", params: { frameMs: 33 } },
            audit: [],
            legs,
            attemptsHistory: [
              {
                valid: true,
                value: 10.83,
                unit: "s",
                confidence: "AMBER",
                reasons: [{ code: "SHUTTLE_LINES_UNVERIFIED" }],
                method: { code: "METHOD_SHUTTLE_TORSO", params: { frameMs: 33 } },
                audit: [],
                legs,
              },
            ],
          },
          "1:sprint_30m": {
            valid: true,
            value: 5.4,
            unit: "s",
            confidence: "GREEN",
            reasons: [],
            method: { code: "METHOD_SPRINT_TORSO", params: { frameMs: 33 } },
            audit: [],
            attemptsHistory: [
              {
                valid: true,
                value: 5.4,
                unit: "s",
                confidence: "GREEN",
                reasons: [],
                method: { code: "METHOD_SPRINT_TORSO", params: { frameMs: 33 } },
                audit: [],
              },
            ],
          },
        },
      }),
    ),
  lang,
  LEGS,
);
await p.reload({ waitUntil: "load" });
await sleep(1500);
const screen = await p.evaluate(() => document.body.innerText);
await p.evaluate(() => {
  const e = /** @type {HTMLElement|null} */ (document.querySelector('[data-act="modal"][data-v="share"]'));
  if (e) e.click();
});
await sleep(400);
await p.evaluate(() => {
  const e = /** @type {HTMLElement|null} */ (document.querySelector('[data-act="print"]'));
  if (e) e.click();
});
await sleep(2500);
const pdf = await p.evaluate(() => {
  const d = document.createElement("div");
  d.innerHTML = /** @type {any} */ (window).__markup.join("\n");
  return d.textContent || "";
});
const want =
  lang === "hi"
    ? { title: "चारों चरण", leg: "चरण 1", far: "दूर की रेखा तक", back: "वापस शुरुआती रेखा तक", total: "कुल 10.83 s" }
    : {
        title: "the four legs",
        leg: "Leg 1",
        far: "to the far line",
        back: "back to the start line",
        total: "Total 10.83 s",
      };
// innerText applies the page's upper-casing of headings, so the comparison ignores case.
/** @param {string} txt @param {Record<string, string>} w */
const has = (txt, w) =>
  Object.fromEntries(Object.entries(w).map(([k, v]) => [k, txt.toLowerCase().includes(v.toLowerCase())]));
const checks = {
  reportCardShowsLegs:
    Object.values(has(screen, want)).every(Boolean) &&
    ["2.70 s", "2.71 s", "2.69 s", "2.73 s"].every(x => screen.includes(x)),
  pdfShowsLegs:
    Object.values(has(pdf, want)).every(Boolean) &&
    ["2.70 s", "2.71 s", "2.69 s", "2.73 s"].every(x => pdf.includes(x)),
  onlyOneLegsBox: (screen.toLowerCase().match(new RegExp(want.title.toLowerCase(), "g")) || []).length === 1, // the 30 m result beside it has none
  printScreenNotUsed: await p.evaluate(
    () => !(/** @type {{__printed?: boolean}} */ (/** @type {unknown} */ (window)).__printed),
  ),
  noPageErrors: errs.length === 0,
};
console.log(
  JSON.stringify({ language: lang, reportCard: has(screen, want), pdf: has(pdf, want), checks, errors: errs }, null, 1),
);
await b.close();
server.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
