#!/usr/bin/env node
// Drives the real WebView of the debug build over the DevTools port forwarded to localhost:9222 (see smoke.sh): seeds
// a small state, presses the
// two pilot CSV buttons, and times how long the capture screen takes to appear (budget 1 s for the screen, S-PERF.2;
// the camera starts after).
// Prints numbers only. Exit 1 if a check fails.
import puppeteer from "puppeteer-core";

const sleep = (/** @type {number} */ ms) => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.connect({ browserURL: "http://localhost:9222", defaultViewport: null });
const pages = await browser.pages();
const page = pages.find(p => /index\.html|appassets|localhost/.test(p.url())) || pages[0];
if (!page) {
  process.stdout.write("no WebView page found\n");
  process.exit(1);
}
const today = new Date().toISOString().slice(0, 10);
/** @param {string} route @param {string} test */
const seed = (route, test) =>
  page.evaluate(
    (route, test, today) => {
      const ath = {
        id: 1,
        name: "Smoke Athlete",
        age: 16,
        gender: "M",
        consent: {
          v: 2,
          at: Date.now(),
          signer: "Smoke Athlete",
          rel: "self",
          minor: false,
          items: { assess: true, video: true, data: true, parent_height: false, location: false },
        },
      };
      const one = {
        valid: true,
        value: 150.2,
        unit: "cm",
        confidence: "GREEN",
        reasons: [],
        method: { code: "METHOD_MANUAL_ENTRY" },
        audit: [],
      };
      localStorage.setItem(
        "sai_ios_state_v5",
        JSON.stringify({
          resultSchema: 2,
          lang: "en",
          route,
          sequencing: "ATHLETE_WISE",
          cameraDistanceM: 2.5,
          lastRefCm: 29.7,
          boxZeroCm: 23,
          calib: {},
          assessor: "Smoke Test",
          athletes: [ath],
          selectedAthleteId: 1,
          selectedTestKey: test,
          session: { mode: "COACH", athleteIds: [1], startedAt: Date.now(), date: today },
          results: { "1:height": { ...one, attemptsHistory: [one] } },
        }),
      );
    },
    route,
    test,
    today,
  );

let bad = 0;
const check = (/** @type {string} */ name, /** @type {boolean} */ pass, /** @type {string} */ extra = "") => {
  process.stdout.write(`${pass ? "ok  " : "FAIL"}  ${name}${extra ? " " + extra : ""}\n`);
  if (!pass) bad++;
};

await seed("roster", "height");
await page.reload({ waitUntil: "load" });
await sleep(1500);
for (const act of ["csvresults", "csvreference"]) {
  const found = await page.evaluate(a => {
    const e = /** @type {HTMLElement|null} */ (document.querySelector(`[data-act="${a}"]`));
    if (e) e.click();
    return !!e;
  }, act);
  check(`button ${act} found and pressed`, found);
  await sleep(1200);
}

await seed("cell", "height");
await page.reload({ waitUntil: "load" });
await sleep(1500);
const ms = await page.evaluate(
  () =>
    new Promise(resolve => {
      const t0 = performance.now();
      const e = [...document.querySelectorAll("button,[data-act]")].find(x =>
        /start capture|कैप्चर/i.test(/** @type {HTMLElement} */ (x).innerText || ""),
      );
      if (!e) return resolve(null);
      /** @type {HTMLElement} */ (e).click();
      const tick = () =>
        document.getElementById("btnRecToggle") ? resolve(performance.now() - t0) : requestAnimationFrame(tick);
      tick();
    }),
);
check("capture screen appears", ms !== null, ms === null ? "" : `${Math.round(ms)} ms (budget 1000 ms)`);
if (ms !== null) check("capture screen under 1 s", ms < 1000);
await browser.disconnect();
process.exit(bad ? 1 : 0);
