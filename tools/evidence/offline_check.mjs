#!/usr/bin/env node
// Reproducible manual check: does the page load its pose AI from its own files, with every remote request blocked,
// and does it
// refuse a tampered model? Prints numbers and messages only; it needs no footage and uses Chrome's fake camera.
//
//   npm run evidence:offline            (normal run)
//   npm run evidence:offline -- --tamper (serves the full model with one byte changed)
//
// Output is recorded in docs/test-evidence/OFFLINE-001.md.
import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const WEB = path.resolve(import.meta.dirname, "../../web");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const tamper = process.argv.includes("--tamper");
const lang = process.argv.includes("--hi") ? "hi" : "en";
/** @type {Record<string, string>} */
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".png": "image/png",
  ".task": "application/octet-stream",
};

const server = http
  .createServer((req, res) => {
    const f = path.join(WEB, decodeURIComponent(new URL(/** @type {string} */ (req.url), "http://x").pathname));
    if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      res.writeHead(404);
      return res.end();
    }
    let body = fs.readFileSync(f);
    if (tamper && f.endsWith("pose_landmarker_full.task")) {
      body = Buffer.from(body);
      body[4096] ^= 0xff;
    }
    res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" });
    res.end(body);
  })
  .listen(0);
const base = `http://localhost:${/** @type {import("node:net").AddressInfo} */ (server.address()).port}`;

// headless "new" is a valid value for Chrome's new headless mode; the types only list true, false and "shell"
const b = await puppeteer.launch({
  executablePath: CHROME,
  headless: /** @type {boolean} */ (/** @type {unknown} */ ("new")),
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
    "--no-sandbox",
  ],
});
const p = await b.newPage();
await p.setViewport({ width: 412, height: 860 });
/** @type {string[]} */
const blocked = [];
/** @type {string[]} */
const errs = [];
const local = new Set();
await p.setBypassServiceWorker(true); // so the page's own requests are visible here and cannot be answered from a cache
await p.setRequestInterception(true);
p.on("request", r => {
  const u = new URL(r.url());
  if (u.hostname === "localhost" || u.protocol === "data:" || u.protocol === "blob:") {
    local.add(u.pathname.split("/").slice(-2).join("/"));
    r.continue();
  } else {
    blocked.push(r.url());
    r.abort();
  }
});
p.on("pageerror", e => errs.push("PAGEERROR " + (e instanceof Error ? e.message : String(e))));
p.on("console", m => {
  if (m.type() === "error" && !/404/.test(m.text())) errs.push("console.error " + m.text().slice(0, 160));
});
/** @param {number} ms */
const sleep = ms => new Promise(r => setTimeout(r, ms));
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
              v: 1,
              at: Date.now(),
              signer: "Sample Athlete",
              rel: "self",
              minor: false,
              items: { assess: true, video: true, data: true, parent_height: false },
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
await sleep(14000);
const hud = await p.evaluate(() => ({
  status: document.getElementById("hudFps")?.innerText,
  message: document.getElementById("hudLive")?.innerText,
}));
console.log(
  JSON.stringify(
    {
      mode: tamper ? "tampered model" : "normal",
      language: lang,
      hud,
      filesLoadedLocally: [...local].filter(x => /task|wasm|vision_bundle/.test(x)),
      remoteRequestsBlocked: blocked,
      errorsAndPolicyViolations: errs,
    },
    null,
    1,
  ),
);
await b.close();
server.close();
