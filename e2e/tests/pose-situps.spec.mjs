// Sit-ups end to end with a scripted skeleton. The camera is Chrome's fake camera (1280x720, 30 fps: the video-quality rule allows recording);
// the pose comes from the test (helpers/fakePose.mjs): the app's request for the pose runtime is answered with a fake module whose detector
// returns the scripted landmarks of a side-view synthetic figure. The app has no test hook; nothing in ios/ was changed.
// The whole 45 s window runs (about 50 s per test).
import { test, expect } from "../helpers/fixtures.mjs";
import { ensureFakeCameras } from "../../tools/fixtures/fake_camera.mjs";
import { STATE_KEY } from "../helpers/app.mjs";
import fs from "node:fs";
import { seedState, loadState, storedVideoSize, measuredHeightResult } from "../helpers/seed.mjs";
import { installFakePose, sitUpScenario, readInjectionLog } from "../helpers/fakePose.mjs";

const { idle } = ensureFakeCameras();
test.use({
  permissions: ["camera"],
  serviceWorkers: "block",      // a service worker would answer the request for the pose runtime before the test's route sees it
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${idle}`, "--autoplay-policy=no-user-gesture-required"] },
});
test.setTimeout(150_000);

const WORDS = { en: { reps: "REPS", knees: "Knees", cues: ["Ready", "Go", "Stop"] }, hi: { reps: "सिट-अप", knees: "घुटने", cues: ["तैयार", "शुरू", "रुकिए"] } };

/**
 * Plays one set from the capture screen to the saved result.
 * @param {import("@playwright/test").Page} page
 * @param {"en"|"hi"} lang
 * @param {import("../helpers/fakePose.mjs").SitUpScenario} scenario
 * @param {boolean} [traceOn] the debug setting of the About screen (stored on the phone); off by default in the app, switched on here to test the trace
 * @returns {Promise<{traces: import("@playwright/test").Download[]}>}  the files the app offered for download during the set (the debug angle trace)
 */
async function playSet(page, lang, scenario, traceOn = true) {
  /** @type {import("@playwright/test").Download[]} */
  const traces = [];
  page.on("download", d => traces.push(d));
  await installFakePose(page, scenario, { repsLabel: WORDS[lang].reps });
  if (traceOn) await page.addInitScript(() => { try { localStorage.setItem("bfa_debug_situp_trace", "1"); } catch { /* storage blocked: the trace stays off and the test says so */ } });
  // The athlete's camera-measured height (Test 1, this session) is the scale for the heel check of the sit-ups; without it that check is amber.
  await loadState(page, seedState({ lang, testKey: "sit_ups", results: measuredHeightResult(170) }));
  await page.getByRole("button", { name: /start capture|कैप्चर/i }).first().click();
  await expect(page.locator("#btnRecToggle")).toBeVisible();
  await expect(page.locator("#vidQuality")).toContainText(/1280×720/, { timeout: 15_000 });
  await expect(page.locator("#vidQuality")).not.toContainText(/cannot record|रिकॉर्ड नहीं कर सकता/);
  // the pose runtime is the fake one and the model verified; wait until frames are being analysed
  await page.waitForFunction(() => /** @type {any} */ (window).__e2e.calls > 5, null, { timeout: 30_000 });
  await page.evaluate(() => { for (const id of ["declAth", "declCoach"]) { const c = /** @type {HTMLInputElement} */ (document.getElementById(id)); c.checked = true; c.dispatchEvent(new Event("change")); } });
  await expect(page.locator("#btnRecToggle")).toBeEnabled();
  await expect(page.locator("#btnRecToggle")).toContainText(lang === "hi" ? /सिट-अप/ : /sit-ups/i);
  await page.locator("#btnRecToggle").click();
  // the set stops by itself 45 s after "go"; the capture screen is then replaced by the result
  await expect(page.locator("#btnRecToggle")).toHaveCount(0, { timeout: 90_000 });
  return { traces };
}

/** @param {import("@playwright/test").Page} page */
async function storedSitUps(page) {
  const state = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY);
  return state.results["1:sit_ups"];
}

/**
 * The live counter's readings, against the scripted rep ends: each reading is one more than the one before, first seen between the top of the
 * rep and a moment after the athlete is flat again; a fouled rep adds nothing.
 * @param {{n: number, s: number|null}[]} seen @param {import("../helpers/fakePose.mjs").SitUpScenario} sc
 */
function expectLiveCount(seen, sc) {
  const clean = sc.reps.filter(r => !r.handsOff);
  expect(seen.map(x => x.n), "the live REPS number goes 0, 1, 2, ... one step per clean rep").toEqual(clean.map((_, i) => i + 1).reduce((a, n) => [...a, n], [0]));
  clean.forEach((r, i) => {
    const at = /** @type {number} */ (seen[i + 1].s);
    expect(at, `rep ${i + 1} shows up after the top of the curl`).toBeGreaterThan(r.start + r.dur * 0.7);
    expect(at, `rep ${i + 1} shows up when the athlete is flat again`).toBeLessThan(r.start + r.dur + 0.5);
  });
}

test("sit-ups: with the debug trace setting off (the default), no trace file is offered after the set", async ({ page }) => {
  const sc = sitUpScenario({ reps: 4 });
  const { traces } = await playSet(page, "en", sc, false);
  const r = await storedSitUps(page);
  expect(r.valid, "the attempt is scored as usual").toBe(true);
  expect(traces, "no angle trace without the setting").toHaveLength(0);
});

for (const lang of /** @type {const} */ (["en", "hi"])) {
  test(`sit-ups: ${lang === "en" ? 10 : 7} clean reps are counted exactly, live and in the result (${lang})`, async ({ page, watch }) => {
    const N = lang === "en" ? 10 : 7;
    const sc = sitUpScenario({ reps: N });
    const { traces } = await playSet(page, lang, sc);

    const r = await storedSitUps(page);
    expect(r.valid, "attempt accepted").toBe(true);
    expect(r.value, "stored value = the number of clean reps").toBe(N);
    expect(r.unit).toBe("reps");
    // The figure's knees are at 75 degrees (under 90), 30 fps, a 49 s clip: nothing caps it but the heel check. The fake pose has no body outline (no segmentation mask), so the
    // buttocks cannot be found: the heel distance cannot be verified, the set is amber with that reason and every rep still counts.
    expect(r.confidence).toBe("AMBER");
    expect(r.reasons).toEqual([{ code: "SITUP_HEEL_GAP_UNVERIFIED", params: { why: "SITUP_WHY_NO_BUTTOCK" } }]);
    // stored as codes and numbers, in no language (KI-007)
    expect(r.method.code).toBe("METHOD_SITUPS");
    expect(r.method.params).toMatchObject({ windowSec: 45, counted: N, reps: N });
    expect(r.method.params.kneeDeg).toBeCloseTo(75, 6);
    expect(r.audit.filter((/** @type {any} */ a) => a.valid && a.code === "REP_VALID").length).toBe(N);
    expect(JSON.stringify({ method: r.method, reasons: r.reasons, audit: r.audit }), "no sentence is stored").not.toMatch(/"(label|detail)"|valid reps|घुटने/);
    expect(r.attemptsHistory).toHaveLength(1);
    expect(r.meta.camW).toBeGreaterThanOrEqual(1280);
    expect(r.meta.clipSec, "the clip is longer than the 30 s minimum").toBeGreaterThan(45);
    expect(await storedVideoSize(page, r.video.key), "the attempt's video is in the media store, whole").toBe(r.video.sizeBytes);

    // what the app said and showed while it ran
    const log = await readInjectionLog(page);
    expect(log.cues.map(c => c.text), "ready, go, stop in the page's language").toEqual(WORDS[lang].cues);
    expectLiveCount(log.reps, sc);      // read from the text of the live region, not from the canvas (KI-008)
    expect(log.region, "the live count is a polite status region").toBe("status|polite");

    // the saved screen and the report card show the count
    const saved = await page.evaluate(() => document.body.innerText);
    expect(saved, "the attempt must not be rejected").not.toMatch(/ATTEMPT REJECTED|अस्वीकृत/i);
    expect(saved).toMatch(new RegExp(`\\b${N}\\b`));
    await page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k) || "{}"); s.route = "report"; localStorage.setItem(k, JSON.stringify(s)); }, STATE_KEY);
    await page.reload();
    await expect(page.locator(".recsheet")).toBeVisible();
    const row = await page.locator(".recsheet .rec-r", { hasText: lang === "hi" ? /सिट-अप/ : /Sit-ups/i }).first().innerText();
    expect(row, "the report row shows the count with its unit").toMatch(new RegExp(`\\b${N}\\b[\\s\\S]*(reps|रेप|सिट-अप)`));
    // The debug angle trace (this server serves the debug folder, as a debug build does): one CSV, numbers only, with the reps the counter found
    expect(traces, "one angle trace for the attempt").toHaveLength(1);
    expect(traces[0].suggestedFilename(), "no name and no id in the file name").toMatch(/^situp_trace_attempt1_[0-9a-z]+\.csv$/);
    const csv = fs.readFileSync(/** @type {string} */ (await traces[0].path()), "utf8").replace(/^\uFEFF/, "");
    expect(csv.split("\n")[0]).toBe("# SITUP_TRACE_V1");
    expect(csv.split("\n").filter(l => l.endsWith(",rep_ok")), "a rep_ok row for every counted rep").toHaveLength(N);
    expect(csv, "no name in the trace").not.toMatch(/Sample|Athlete|Assessor/);
    expect(watch.errors).toEqual([]);
  });
}

test("sit-ups: reps with the hands off the neck are not counted, the clean ones are (en)", async ({ page, watch }) => {
  const sc = sitUpScenario({ reps: 10, fouls: [3, 7] });
  await playSet(page, "en", sc);

  const r = await storedSitUps(page);
  expect(r.valid).toBe(true);
  expect(r.value, "10 reps done, 2 with the hands off the neck: 8 count").toBe(8);
  expect(r.confidence, "amber only because the figure has no body outline for the buttocks (see the first test)").toBe("AMBER");
  expect(r.reasons.map((/** @type {any} */ x) => x.code)).toEqual(["SITUP_HEEL_GAP_UNVERIFIED"]);
  expect(r.method.params).toMatchObject({ counted: 8, reps: 10 });
  const fouled = r.audit.filter((/** @type {any} */ a) => !a.valid);
  expect(fouled.map((/** @type {any} */ a) => [a.code, a.params.n, a.rule, a.params.fouls])).toEqual([["REP_FOUL", 3, "2a", ["FOUL_2A"]], ["REP_FOUL", 7, "2a", ["FOUL_2A"]]]);
  expect(r.audit.filter((/** @type {any} */ a) => a.valid)).toHaveLength(8);

  const liveLog = await readInjectionLog(page);      // before the reloads below, which start the page's log afresh

  // The same stored result in the other language: the report card, the PDF print area and the rep list are made from the codes at the moment of showing.
  const showIn = async (/** @type {"en"|"hi"} */ lang) => {
    await page.evaluate(([k, l]) => { const s = JSON.parse(localStorage.getItem(k) || "{}"); s.route = "report"; s.lang = l; localStorage.setItem(k, JSON.stringify(s)); }, /** @type {[string, string]} */ ([STATE_KEY, lang]));
    await page.reload();
    await expect(page.locator(".recsheet")).toBeVisible();
    const card = await page.locator(".recsheet").innerText();
    await page.locator('[data-act="modal"][data-v="share"]').click();
    await page.locator('.sheet [data-act="print"]').click();
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__printCalls)).toBeGreaterThan(0);
    const pdf = await page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById("print-root")).innerText);
    return { card, pdf };
  };
  const hi = await showIn("hi");
  for (const [where, text] of Object.entries(hi)) {
    expect(text, `${where} in Hindi lists the fouled reps by number and rule`).toContain("हाथ गर्दन/सिर से हटे");
    expect(text, `${where} in Hindi`).toMatch(/रेप\s*3/);
    expect(text).not.toContain("hands unclasped");
  }
  const en = await showIn("en");
  for (const [where, text] of Object.entries(en)) {
    expect(text, `${where} back in English`).toContain("hands unclasped from neck/head");
    expect(text).not.toContain("हाथ गर्दन/सिर से हटे");
  }

  expectLiveCount(liveLog.reps, sc);
  expect(watch.errors).toEqual([]);
});
