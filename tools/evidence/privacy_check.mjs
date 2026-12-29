#!/usr/bin/env node
// Reproducible manual check for the consent screen and the About screen, in English and Hindi: prints what the
// screens say, the
// number of consent items (location must be optional), and any page error or remote request. Needs no footage.
//
//   npm run evidence:privacy
//
// Output is recorded in docs/test-evidence/PRIVACY-001.md.
import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const WEB = path.resolve(import.meta.dirname, "../../web");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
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

// headless "new" is a valid value for Chrome's new headless mode; the types only list true, false and "shell"
const b = await puppeteer.launch({
  executablePath: CHROME,
  headless: /** @type {boolean} */ (/** @type {unknown} */ ("new")),
  args: ["--no-sandbox"],
});
/** @param {number} ms */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const report = [];
let failed = false;

for (const lang of ["en", "hi"]) {
  const p = await b.newPage();
  await p.setViewport({ width: 412, height: 860 });
  /** @type {string[]} */
  const remote = [];
  /** @type {string[]} */
  const errs = [];
  await p.setBypassServiceWorker(true);
  await p.setRequestInterception(true);
  p.on("request", r => {
    const u = new URL(r.url());
    if (u.hostname === "localhost" || u.protocol === "data:" || u.protocol === "blob:") r.continue();
    else {
      remote.push(r.url());
      r.abort();
    }
  });
  p.on("pageerror", e => errs.push("PAGEERROR " + (e instanceof Error ? e.message : String(e))));
  p.on("console", m => {
    if (m.type() === "error" && !/404/.test(m.text())) errs.push("console.error " + m.text().slice(0, 160));
  });
  await p.goto(base + "/index.html", { waitUntil: "load" });
  /** @param {string} route @param {unknown} consent */
  const seed = (route, consent) =>
    p.evaluate(
      (l, rt, c) =>
        localStorage.setItem(
          "sai_ios_state_v5",
          JSON.stringify({
            lang: l,
            route: rt,
            sequencing: "ATHLETE_WISE",
            cameraDistanceM: 2.5,
            lastRefCm: 29.7,
            boxZeroCm: 23,
            calib: {},
            assessor: "Test Assessor",
            athletes: [{ id: 1, name: "Sample Athlete", age: 16, gender: "M", consent: c }],
            selectedAthleteId: 1,
            selectedTestKey: "sit_ups",
            results: {},
            session: { mode: "COACH", athleteIds: [1], date: new Date().toISOString().slice(0, 10) },
          }),
        ),
      lang,
      route,
      consent,
    );

  await seed("consent", null);
  await p.reload({ waitUntil: "load" });
  await sleep(800);
  const consent = await p.evaluate(() =>
    [.../** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll("label.chk"))].map(l => ({
      key: /** @type {HTMLInputElement} */ (l.querySelector("input")).dataset.ck,
      text: l.innerText.trim(),
    })),
  );

  await seed("about", null);
  await p.reload({ waitUntil: "load" });
  await sleep(800);
  const about = await p.evaluate(() => /** @type {HTMLElement} */ (document.querySelector("main")).innerText);

  await seed("home", null);
  await p.reload({ waitUntil: "load" });
  await sleep(800);
  const homeFooter = await p.evaluate(() =>
    [.../** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-act="go"][data-s="about"]'))].map(e =>
      e.innerText.trim(),
    ),
  );

  const ok =
    consent.length === 5 &&
    consent.some(c => c.key === "location") &&
    /\d+\.\d+/.test(about) &&
    homeFooter.length === 1 &&
    !errs.length &&
    !remote.length;
  if (!ok) failed = true;
  report.push({
    language: lang,
    consentItems: consent,
    aboutScreen: about,
    aboutButtonOnHome: homeFooter,
    remoteRequestsBlocked: remote,
    errors: errs,
    ok,
  });
  await p.close();
}
console.log(JSON.stringify(report, null, 1));
await b.close();
server.close();
process.exit(failed ? 1 : 0);
