#!/usr/bin/env node
// Reproducible manual check of the recording limits on the capture screen (rulings C27 and C38, Concept Note 6.3.1):
// the Height recording
// has a maximum of 30 s, so about 5 s before it the screen must show a countdown ("stops in N s"), and at 30 s the
// recording must stop by
// itself. Chrome's fake camera shows a test pattern, never a person; the script prints times only.
//
//   npm run evidence:limits            (about 40 s)
//
// Output is recorded in docs/test-evidence/LIMITS-001.md.
import puppeteer from "puppeteer-core";
import { ensureFakeCameras } from "../fixtures/fake_camera.mjs";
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
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-video-capture=${ensureFakeCameras().idle}`,
    "--autoplay-policy=no-user-gesture-required",
    "--no-sandbox",
  ],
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
await p.goto(base + "/index.html", { waitUntil: "load" });
await p.evaluate(
  l =>
    localStorage.setItem(
      "sai_ios_state_v5",
      JSON.stringify({
        lang: l,
        route: "cell",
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
        selectedTestKey: "height",
        results: {},
        session: { mode: "COACH", athleteIds: [1], date: new Date().toISOString().slice(0, 10) },
      }),
    ),
  lang,
);
await p.reload({ waitUntil: "load" });
await sleep(1200);
await p.evaluate(() => {
  const e = [.../** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll("button,[data-act]"))].find(x =>
    /start capture|कैप्चर/i.test(x.innerText || ""),
  );
  if (e) e.click();
});
await p.waitForSelector("#btnRecToggle", { timeout: 20000 });
await sleep(6000);
await p.evaluate(() => {
  for (const id of ["declAth", "declCoach"]) {
    const c = /** @type {HTMLInputElement} */ (document.getElementById(id));
    c.checked = true;
    c.dispatchEvent(new Event("change"));
  }
});
const t0 = await p.evaluate(() => {
  const t = performance.now();
  /** @type {HTMLElement} */ (document.getElementById("btnRecToggle")).click();
  return t;
});
const samples = [];
let leftAt = null;
for (let i = 0; i < 400 && leftAt === null; i++) {
  await sleep(250);
  const s = await p.evaluate(() => {
    const h = document.getElementById("hudTimer");
    return h ? { text: h.innerText, warn: h.classList.contains("warn"), now: performance.now() } : null;
  });
  if (!s) leftAt = await p.evaluate(() => performance.now());
  else samples.push({ s: +((s.now - t0) / 1000).toFixed(1), text: s.text, warn: s.warn });
}
const firstWarn = samples.find(x => x.warn),
  lastBefore = samples.filter(x => !x.warn).at(-1);
const left = leftAt === null ? null : +((leftAt - t0) / 1000).toFixed(1);
const warnTexts = samples.filter(x => x.warn).map(x => x.text);
const checks = {
  noCountdownBefore25s: !!lastBefore && lastBefore.s < 25.5 && !samples.some(x => x.warn && x.s < 24.5),
  countdownFrom25s: !!firstWarn && firstWarn.s >= 24.5 && firstWarn.s <= 26.5,
  countdownTextSaysStopsIn: warnTexts.length > 0 && warnTexts.every(x => (lang === "hi" ? /रुकेगा/ : /stops in/).test(x)),
  countdownCountsDown:
    warnTexts.length > 2 &&
    Number(warnTexts[0].match(/\d+/)) > Number(/** @type {string} */ (warnTexts.at(-1)).match(/\d+/)),
  stoppedByItselfAt30s: left !== null && left >= 29.5 && left <= 32,
  noPageErrors: errs.length === 0,
};
console.log(
  JSON.stringify(
    {
      language: lang,
      test: "height (maximum 30 s)",
      firstCountdownAtS: firstWarn?.s,
      firstCountdownText: firstWarn?.text,
      lastCountdownText: warnTexts.at(-1),
      leftCaptureScreenAtS: left,
      checks,
      errors: errs,
    },
    null,
    1,
  ),
);
await b.close();
server.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
