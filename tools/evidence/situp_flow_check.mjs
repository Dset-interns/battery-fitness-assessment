#!/usr/bin/env node
// Reproducible manual check of the sit-up start and stop: pressing Start gives an audible "ready" then "go" (counting
// begins at "go"), and the
// set stops by itself with a "stop" cue at the end of the window. Chrome's fake camera shows a test pattern, never a
// person; the sound
// is recorded by replacing AudioContext and speechSynthesis in the page, so the check needs no speaker and prints
// times only.
//
//   npm run evidence:situps            (about one minute: the whole 45 s window runs)
//
// Output is recorded in docs/test-evidence/SITUPS-001.md.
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
/**
 * One recorded sound: a beep (what: the frequency) or a spoken cue (what: the text and language). @typedef {{at:
 * number, kind: string, what: string | number}} Cue
 */
await p.evaluateOnNewDocument(() => {
  // The page's sound is replaced by recorders, so this is a deliberate narrow stand-in for the window, not a
  // loosening of the checks.
  const win = /** @type {any} */ (window);
  win.__cues = [];
  /** @param {string} kind @param {string | number} what */
  const mark = (kind, what) => win.__cues.push({ at: performance.now(), kind, what });
  win.AudioContext = class {
    constructor() {
      this.currentTime = 0;
      this.state = "running";
      this.destination = {};
    }
    resume() {}
    createGain() {
      return { gain: { value: 0 }, connect() {} };
    }
    createOscillator() {
      return {
        frequency: { value: 0 },
        connect() {},
        start() {
          mark("beep", this.frequency.value);
        },
        stop() {},
      };
    }
  };
  win.SpeechSynthesisUtterance = class {
    /** @param {string} text */
    constructor(text) {
      this.text = text;
    }
  };
  Object.defineProperty(window, "speechSynthesis", {
    value: { speak: /** @param {{text: string, lang: string}} u */ u => mark("say", u.text + " (" + u.lang + ")") },
  });
});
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
        selectedTestKey: "sit_ups",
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
await sleep(6000); // the pose model loads
const label = await p.$eval("#btnRecToggle", e => /** @type {HTMLElement} */ (e).innerText.trim());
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
let leftAt = null;
for (let i = 0; i < 700 && leftAt === null; i++) {
  await sleep(100);
  if (!(await p.$("#btnRecToggle"))) leftAt = await p.evaluate(() => performance.now());
}
const cues = (await p.evaluate(() => /** @type {{__cues: Cue[]}} */ (/** @type {unknown} */ (window)).__cues)).map(
  c => ({ afterStartS: +((c.at - t0) / 1000).toFixed(2), kind: c.kind, what: c.what }),
);
const said = /** @type {{afterStartS: number, kind: string, what: string}[]} */ (cues.filter(c => c.kind === "say")); // spoken cues carry their text
/** @param {string} w */
const at = w => said.find(c => c.what.startsWith(w))?.afterStartS;
const words = lang === "hi" ? ["तैयार", "शुरू", "रुकिए"] : ["Ready", "Go", "Stop"];
// a cue that was never said is undefined here, and every comparison with it below is false: the check fails, as it
// should
const [ready, go, stop] = /** @type {number[]} */ (words.map(at));
const left = leftAt === null ? null : +((leftAt - t0) / 1000).toFixed(2);
const checks = {
  startButtonSaysSitUps: /sit-up|सिट-अप/i.test(label),
  readyAbout1_5s: ready >= 1.3 && ready <= 2.0,
  goAbout3_5s: go >= 3.3 && go <= 4.2,
  goAfterReady: go > ready,
  stopAbout45sAfterGo: stop - go >= 44.9 && stop - go <= 46.5,
  leftTheCaptureScreenAfterStop: left !== null && left - stop >= 0.5 && left - stop <= 3,
  noPageErrors: errs.length === 0,
};
console.log(
  JSON.stringify(
    { language: lang, startButton: label, cues, leftCaptureScreenAfterS: left, checks, errors: errs },
    null,
    1,
  ),
);
await b.close();
server.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
