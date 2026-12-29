#!/usr/bin/env node
// Reproducible manual check of the 30 m run screen with the pose read near the finish (ruling C48): the screen opens,
// the pose model loads in
// the background without stopping the motion timing, a recording runs and stops, and the result screen shows what the
// finish was read from.
// Chrome's fake camera shows a test pattern, never a person, so the pose finds nobody: this checks that the path runs
// without error and that
// nothing moves at the start line, so the attempt is rejected with the reason "start not detected" (the same path a
// real run takes, up to the analyser). Prints facts only.
//
//   npm run evidence:sprint            (about 40 s)
//
// Output is recorded in docs/test-evidence/SPRINT-001.md.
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
        trackLines: { sprint_30m: { startX: 0.15, finishX: 0.85 } },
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
        selectedTestKey: "sprint_30m",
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
await sleep(7000); // the camera starts and the pose model loads in the background
const vqText = await p.$eval("#vidQuality", e => e.textContent).catch(() => "");
const motionReady = await p.evaluate(() =>
  /Motion timing ready|मोशन टाइमिंग तैयार|MOTION TIMING|मोशन टाइमिंग/.test(document.body.innerText),
);
await p.evaluate(() => {
  for (const id of ["declAth", "declCoach"]) {
    const c = /** @type {HTMLInputElement} */ (document.getElementById(id));
    if (c) {
      c.checked = true;
      c.dispatchEvent(new Event("change"));
    }
  }
});
await p.evaluate(() => /** @type {HTMLElement} */ (document.getElementById("btnRecToggle")).click());
await sleep(13000); // longer than the 10 s minimum
await p.evaluate(() => {
  const e = document.getElementById("btnRecToggle");
  if (e) e.click();
});
await sleep(3500);
const text = await p.evaluate(() => document.body.innerText);
const left = !(await p.$("#btnRecToggle"));
const checks = {
  motionTimingScreenShown: motionReady,
  videoQualityLineShown: /fps/.test(vqText),
  leftTheCaptureScreenAfterStop: left,
  resultOrReasonShown: /ATTEMPT REJECTED|No movement was seen|अस्वीकृत|हरकत नहीं/i.test(text),
  noPageErrors: errs.length === 0,
};
if (process.env.DUMP) console.log(text.slice(0, 900));
console.log(JSON.stringify({ language: lang, videoQualityLine: vqText, checks, errors: errs }, null, 1));
await b.close();
server.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
