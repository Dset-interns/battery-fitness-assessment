// Sit-ups end to end: a scripted figure lies, sits up and is drawn into the camera; the pose model is answered by the
// test (helpers/fakePose.mjs). The app counts live and reads the saved clip again. Each test records the whole 45 s.
import { cameraBrowser } from "../../helpers/camera.mjs";
import { test, expect } from "../../helpers/fixtures.mjs";
import { STATE_KEY, pdfMarkupText } from "../../helpers/app.mjs";
import fs from "node:fs";
import { seedState, loadState, storedVideoSize, measuredHeightResult } from "../../helpers/seed.mjs";
import { installFakePose, sitUpScenario, readInjectionLog } from "../../helpers/fakePose.mjs";
import {
  openCamera,
  expectCameraGoodEnough,
  confirmAndOpenFullScreen,
  waitForCaptureEnd,
} from "../../helpers/capture.mjs";

test.use(cameraBrowser({ ownPose: true }));
test.setTimeout(150_000);

const WORDS = {
  en: { reps: "REPS", knees: "Knees", cues: ["Ready", "Go", "Stop"] },
  hi: { reps: "सिट-अप", knees: "घुटने", cues: ["तैयार", "शुरू", "रुकिए"] },
};

/**
 * Plays one set from the capture screen to the saved result.
 * @param {import("@playwright/test").Page} page
 * @param {"en"|"hi"} lang
 * @param {import("../../helpers/fakePose.mjs").SitUpScenario} scenario
 * @param {boolean} [traceOn] the debug setting of the About screen (stored on the phone); off by default in the app,
 * switched on here to test the trace
 * @returns {Promise<{traces: import("@playwright/test").Download[]}>}  the files the app offered for download during
 * the set (the debug angle trace)
 */
async function playSet(page, lang, scenario, traceOn = true) {
  /** @type {import("@playwright/test").Download[]} */
  const traces = [];
  page.on("download", d => traces.push(d));
  await installFakePose(page, scenario, { repsLabel: WORDS[lang].reps, drawnCamera: true });
  if (traceOn)
    await page.addInitScript(() => {
      try {
        localStorage.setItem("bfa_debug_situp_trace", "1");
      } catch {
        /* storage blocked: the trace stays off and the test says so */
      }
    });
  // The athlete's camera-measured height (Test 1, this session) is the scale for the heel check of the sit-ups;
  // without it that check is amber.
  await loadState(page, seedState({ lang, testKey: "sit_ups", results: measuredHeightResult(170) }));
  await openCamera(page);
  await expectCameraGoodEnough(page);
  // the pose runtime is the fake one and the model verified; wait until frames are being analysed
  await page.waitForFunction(() => /** @type {any} */ (window).__e2e.calls > 5, null, { timeout: 30_000 });
  await confirmAndOpenFullScreen(page);
  await expect(page.locator("#jrOv"), "the full-screen camera in the page's language").toContainText(
    lang === "hi" ? /रिकॉर्ड के लिए तैयार/ : /Ready to record/,
  );
  await page.locator("#jrGo").click();
  // the set stops by itself 45 s after "go"; the capture screen is then replaced by the result
  await waitForCaptureEnd(page, 90_000);
  return { traces };
}

/** @param {import("@playwright/test").Page} page */
async function storedSitUps(page) {
  const state = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY);
  return state.results["1:sit_ups"];
}

/**
 * The live counter's readings, against the scripted rep ends: each reading is one more than the one before, first
 * seen between the top of the
 * rep and a moment after the athlete is flat again; a fouled rep adds nothing.
 * @param {{n: number, s: number|null}[]} seen @param {import("../../helpers/fakePose.mjs").SitUpScenario} sc
 */
function expectLiveCount(seen, sc) {
  const clean = sc.reps.filter(r => !r.handsOff);
  expect(
    seen.map(x => x.n),
    "the live REPS number goes 0, 1, 2, ... one step per clean rep",
  ).toEqual(clean.map((_, i) => i + 1).reduce((a, n) => [...a, n], [0]));
  clean.forEach((r, i) => {
    const at = /** @type {number} */ (seen[i + 1].s);
    expect(at, `rep ${i + 1} shows up after the top of the curl`).toBeGreaterThan(r.start + r.dur * 0.7);
    expect(at, `rep ${i + 1} shows up when the athlete is flat again`).toBeLessThan(r.start + r.dur + 0.5);
  });
}

for (const lang of /** @type {const} */ (["en", "hi"])) {
  const traceOn = lang === "en"; // the debug setting; off by default in the app
  test(`sit-ups: ${lang === "en" ? 10 : 7} clean reps are counted exactly, live and in the result; the angle trace is ${traceOn ? "offered with" : "not offered without"} its setting (${lang})`, async ({
    page,
    watch,
  }) => {
    const N = lang === "en" ? 10 : 7;
    const sc = sitUpScenario({ reps: N });
    const { traces } = await playSet(page, lang, sc, traceOn);

    const r = await storedSitUps(page);
    expect(r.valid, "attempt accepted").toBe(true);
    expect(r.value, "stored value = the number of clean reps").toBe(N);
    expect(r.unit).toBe("reps");
    // The figure lies with its heels too far from the buttocks: amber with that reason, and every rep still counts.
    // Nothing else is unsure: the body and the pictures give the same count.
    expect(r.confidence).toBe("AMBER");
    expect(r.reasons.map((/** @type {any} */ x) => x.code)).toEqual(["SITUP_HEEL_GAP"]);
    expect(r.reasons[0].params.gapCm).toBeGreaterThan(30);
    expect(r.meta.analysis).toMatchObject({ ok: true, counted: N, live: N, byBody: N, byPicture: N });
    // stored as codes and numbers, in no language (KI-007)
    expect(r.method.code).toBe("METHOD_SITUPS_CLIP");
    expect(r.method.params).toMatchObject({ windowSec: 45, counted: N, reps: N });
    expect(r.audit.filter((/** @type {any} */ a) => a.valid && a.code === "REP_VALID").length).toBe(N);
    expect(
      JSON.stringify({ method: r.method, reasons: r.reasons, audit: r.audit }),
      "no sentence is stored",
    ).not.toMatch(/"(label|detail)"|valid reps|घुटने/);
    expect(r.attemptsHistory).toHaveLength(1);
    expect(r.meta.camW).toBeGreaterThanOrEqual(1280);
    expect(r.meta.clipSec, "the clip is longer than the 30 s minimum").toBeGreaterThan(45);
    expect(await storedVideoSize(page, r.video.key), "the attempt's video is in the media store, whole").toBe(
      r.video.sizeBytes,
    );

    // what the app said and showed while it ran
    const log = await readInjectionLog(page);
    expect(
      log.cues.map(c => c.text),
      "ready, go, stop in the page's language",
    ).toEqual(WORDS[lang].cues);
    expectLiveCount(log.reps, sc); // read from the text of the live region, not from the canvas (KI-008)
    expect(log.region, "the live count is a polite status region").toBe("status|polite");

    // the saved screen and the report card show the count
    const saved = await page.evaluate(() => document.body.innerText);
    expect(saved, "the attempt must not be rejected").not.toMatch(/ATTEMPT REJECTED|अस्वीकृत/i);
    expect(saved).toMatch(new RegExp(`\\b${N}\\b`));
    await page.evaluate(k => {
      const s = JSON.parse(localStorage.getItem(k) || "{}");
      s.route = "report";
      localStorage.setItem(k, JSON.stringify(s));
    }, STATE_KEY);
    await page.reload();
    await expect(page.locator(".recsheet")).toBeVisible();
    const row = await page
      .locator(".recsheet .rec-r", { hasText: lang === "hi" ? /सिट-अप/ : /Sit-ups/i })
      .first()
      .innerText();
    expect(row, "the report row shows the count with its unit").toMatch(
      new RegExp(`\\b${N}\\b[\\s\\S]*(reps|रेप|सिट-अप)`),
    );
    expect(watch.errors).toEqual([]);
    // The debug angle trace (this server serves the debug folder, as a debug build does): one CSV, numbers only, with
    // the reps the counter found
    expect(traces, "one angle trace for the attempt, or none without the setting").toHaveLength(traceOn ? 1 : 0);
    if (!traceOn) return;
    expect(traces[0].suggestedFilename(), "no name and no id in the file name").toMatch(
      /^situp_trace_attempt1_[0-9a-z]+\.csv$/,
    );
    const csv = fs.readFileSync(/** @type {string} */ (await traces[0].path()), "utf8").replace(/^\uFEFF/, "");
    expect(csv.split("\n")[0]).toBe("# SITUP_TRACE_V1");
    expect(
      csv.split("\n").filter(l => l.endsWith(",rep_ok")),
      "a rep_ok row for every counted rep",
    ).toHaveLength(N);
    expect(csv, "no name in the trace").not.toMatch(/Sample|Athlete|Assessor/);
  });
}

test("sit-ups: reps with the hands off the neck are not counted, the clean ones are (en)", async ({ page, watch }) => {
  const sc = sitUpScenario({ reps: 10, fouls: [3, 7] });
  await playSet(page, "en", sc);

  const r = await storedSitUps(page);
  expect(r.valid).toBe(true);
  expect(r.value, "10 reps done, 2 with the hands off the neck: 8 count").toBe(8);
  expect(r.confidence, "amber only because the figure's heels are far from the buttocks (see the first test)").toBe(
    "AMBER",
  );
  expect(r.reasons.map((/** @type {any} */ x) => x.code)).toEqual(["SITUP_HEEL_GAP"]);
  expect(r.method.params).toMatchObject({ counted: 8, reps: 10 });
  const fouled = r.audit.filter((/** @type {any} */ a) => !a.valid);
  expect(fouled.map((/** @type {any} */ a) => [a.code, a.params.n, a.rule, a.params.fouls])).toEqual([
    ["REP_FOUL", 3, "2a", ["FOUL_2A"]],
    ["REP_FOUL", 7, "2a", ["FOUL_2A"]],
  ]);
  expect(r.audit.filter((/** @type {any} */ a) => a.valid)).toHaveLength(8);

  const liveLog = await readInjectionLog(page); // before the reloads below, which start the page's log afresh

  // The same stored result in the other language: the report card, the PDF print area and the rep list are made from
  // the codes at the moment of showing.
  const showIn = async (/** @type {"en"|"hi"} */ lang) => {
    await page.evaluate(([k, l]) => {
      const s = JSON.parse(localStorage.getItem(k) || "{}");
      s.route = "report";
      s.lang = l;
      localStorage.setItem(k, JSON.stringify(s));
    }, /** @type {[string, string]} */ ([STATE_KEY, lang]));
    await page.reload();
    await expect(page.locator(".recsheet")).toBeVisible();
    const card = await page.locator(".recsheet").innerText();
    await page.locator('[data-act="modal"][data-v="share"]').click();
    const dl = page.waitForEvent("download", { timeout: 30_000 });
    await page.locator('.sheet [data-act="print"]').click();
    await dl;
    const pdf = await pdfMarkupText(page);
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
