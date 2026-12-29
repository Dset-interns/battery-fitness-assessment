// A vertical jump recorded and measured in a real browser: a drawn wall with an A4 sheet, a scripted skeleton with a
// KNOWN rise, no person.
// The script time is painted into the picture as light and dark cells, so the skeleton is the right one in the live
// pass and again when the saved clip is read frame by frame.
import { test, expect } from "../helpers/fixtures.mjs";
import { installFakePose, jumpScenario } from "../helpers/fakePose.mjs";
import { seedState, heightResult, loadState } from "../helpers/seed.mjs";
import { STATE_KEY } from "../helpers/app.mjs";
import { expectSharedSizes, expectRoundBack } from "../helpers/look.mjs";

test.use({ serviceWorkers: "block" });
test.setTimeout(150_000);

/**
 * The highest picture is up to half a frame from the top of the jump, and the camera of a test PC gives 20 to 28
 * pictures a second. Five runs on 25 Dec 2026 read 34.1 to 34.8 for a true 35.
 */
const TOL_CM = 1.5;
const STATURE_CM = 160,
  PX_PER_CM = 4,
  RISE_CM = 35;
const scenario = (/** @type {boolean} */ jumps) =>
  jumpScenario({
    statureCm: STATURE_CM,
    pxPerCm: PX_PER_CM,
    sideOn: true,
    armAt: 2,
    armDur: 0.6,
    dipAt: jumps ? 6 : 900,
    dipDur: 0.4,
    dipDepthCm: 14,
    upDur: 0.25,
    riseCm: RISE_CM,
    absorbDepthCm: 8,
    absorbDur: 0.5,
    jitterPx: 0,
  });

/**
 * The drawn camera and the clock in the picture.
 * @param {import("@playwright/test").Page} page
 * @param {{jumps?: boolean, sheet?: boolean}} [o]
 */
async function drawnCamera(page, { jumps = true, sheet = true } = {}) {
  await installFakePose(page, scenario(jumps));
  await page.addInitScript(
    ({ hasSheet, k }) => {
      const W = 720,
        H = 1280,
        BITS = 14,
        w = /** @type {any} */ (window),
        cellX = (/** @type {number} */ i) => 20 + i * 48;
      const clock = () =>
        w.__jumpStart ? Math.min(2 ** BITS - 1, Math.round((performance.now() - w.__jumpStart) / 10)) : 0;
      const draw = (/** @type {CanvasRenderingContext2D} */ x) => {
        x.fillStyle = "#8a8f96";
        x.fillRect(0, 0, W, H);
        for (let i = 0; i < 60; i++) {
          x.fillStyle = i % 2 ? "#6b7078" : "#a4a9b0";
          x.fillRect(((i * 197) % 700) - 20, ((i * 331) % 1200) - 20, 18 + ((i * 7) % 40), 10 + ((i * 11) % 50));
        }
        if (hasSheet) {
          x.fillStyle = "#8a8f96";
          x.fillRect(60, 560, 144, 180);
          x.fillStyle = "#fff";
          x.fillRect(90, 590, 21 * k, 29.7 * k);
        }
        const c = clock();
        for (let i = 0; i < BITS; i++) {
          x.fillStyle = (c >> i) & 1 ? "#fff" : "#000";
          x.fillRect(cellX(i), H - 44, 48, 44);
        }
      };
      navigator.mediaDevices.getUserMedia = async () => {
        const cv = document.createElement("canvas");
        cv.width = W;
        cv.height = H;
        const x = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
        draw(x);
        setInterval(() => draw(x), 33);
        return cv.captureStream(30);
      };
      const small = document.createElement("canvas");
      small.width = BITS;
      small.height = 1;
      const sx = /** @type {CanvasRenderingContext2D} */ (small.getContext("2d", { willReadFrequently: true }));
      let n = 0;
      w.__e2ePose = (/** @type {HTMLVideoElement} */ video) => {
        const vw = video.videoWidth,
          vh = video.videoHeight,
          q = vw / W;
        if (!vw) return { landmarks: [], segmentationMasks: [] };
        for (let i = 0; i < BITS; i++)
          sx.drawImage(video, (cellX(i) + 14) * q, vh - 32 * q, 20 * q, 20 * q, i, 0, 1, 1);
        const d = sx.getImageData(0, 0, BITS, 1).data;
        let c = 0;
        for (let i = 0; i < BITS; i++) if (d[i * 4] > 127) c |= 1 << i;
        w.__e2e.calls++;
        return { landmarks: [w.e2eJumpLandmarks(w.__e2e.scenario, c / 100, vw, vh, n++)], segmentationMasks: [] };
      };
      // The camera check before a recording (27 fps or more) is not what is tested here, and a busy test PC draws
      // fewer: it is told 30. The jump is still read from the frames that were really recorded.
      HTMLVideoElement.prototype.getVideoPlaybackQuality = () =>
        /** @type {any} */ ({ totalVideoFrames: Math.round(performance.now() * 0.03), droppedVideoFrames: 0 });
      setInterval(
        () => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: 90, gamma: 0 })),
        100,
      );
    },
    { hasSheet: sheet, k: PX_PER_CM },
  );
}

/** Opens the test page, then its camera. @param {import("@playwright/test").Page} page @param {"en"|"hi"} [lang] */
async function openCamera(page, lang = "en") {
  await loadState(page, seedState({ lang, testKey: "vertical_jump", results: heightResult(STATURE_CM) }));
  await page.locator("#btnOpenCamera").click();
  await page.waitForFunction(() => /** @type {any} */ (window).__e2e.calls > 5, null, { timeout: 30_000 });
}
/** @param {import("@playwright/test").Page} page */
const tick = async page => {
  for (const id of ["declAth", "declCoach"]) await page.locator(`#hsDecl #${id}`).check();
};
/** @param {import("@playwright/test").Page} page */
const stored = page =>
  page.evaluate(k => JSON.parse(localStorage.getItem(k) || "{}").results["1:vertical_jump"], STATE_KEY);
/** @param {import("@playwright/test").Page} page @param {string} name */
const shot = async (page, name) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

test("a scripted 35 cm jump, from the test page to the result sheet: the app finds the A4 sheet, reads the jump within 1.5 cm, keeps the video, and lists what was checked", async ({
  page,
  watch,
}) => {
  await drawnCamera(page);
  await openCamera(page);
  await expect(page.locator("#hsPill")).toContainText("A4 sheet found", { timeout: 20_000 });
  await expect(page.locator("#hsDone")).toBeDisabled();
  await shot(page, "setup");
  await expectRoundBack(page, "#hsBack");
  await expectSharedSizes(page, ".hs-top, .hs-sheet, .hs-bar");
  await tick(page);
  await expect(page.locator("#hsDone")).toBeEnabled();
  await page.locator("#hsDone").click();
  await expect(page.locator("#jrGo")).toBeVisible();
  await shot(page, "ready");
  await expectRoundBack(page, "#jrCancel");
  await expectSharedSizes(page, ".jr");
  await page.evaluate(() => {
    /** @type {any} */ (window).__jumpStart = performance.now();
    document.getElementById("jrGo")?.click();
  });
  await expect(page.locator("#jgTitle")).toContainText("Keep your hand up", { timeout: 15_000 });
  await shot(page, "hold");
  await expectRoundBack(page, "#jgCancel");
  await expectSharedSizes(page, ".jg");
  await expect(page.locator("#jgTitle")).toContainText("Now jump", { timeout: 15_000 });
  await shot(page, "jump");
  await expect(page.locator("#savedSheet")).toBeVisible({ timeout: 90_000 });
  const r = await stored(page);
  expect(r.valid).toBe(true);
  expect(Math.abs(r.value - RISE_CM)).toBeLessThanOrEqual(TOL_CM);
  expect(r.video.sizeBytes).toBeGreaterThan(10_000);
  await expect(page.locator("#savedSheet")).toContainText(r.value.toFixed(1));
  await expect(page.locator(".jgrp")).toHaveCount(0); // no page between the recording and its result
  await expect(page.locator("#savedChecks")).toContainText("Checks of the jump");
  await shot(page, "saved");
  await page.locator("#savedChecks > summary").click();
  await expect(page.locator("#savedChecks .jgr").first()).toBeVisible();
  await shot(page, "saved-open");
  await expectSharedSizes(page, ".ks-wrap");
  expect(watch.errors).toEqual([]);
});

test("without an A4 sheet Done says once what that means, and the second press goes on, as before (Hindi)", async ({
  page,
  watch,
}) => {
  await drawnCamera(page, { sheet: false });
  await openCamera(page, "hi");
  await tick(page);
  await expect(page.locator("#hsDone")).toBeEnabled();
  await page.locator("#hsDone").click();
  await expect(page.locator("#hsNote")).toContainText("अनुमान");
  await expect(page.locator("#jrGo")).toBeHidden();
  await shot(page, "nosheet-hi");
  await page.locator("#hsDone").click();
  await expect(page.locator("#jrGo")).toBeVisible();
  expect(watch.errors).toEqual([]);
});

/** @param {number|null} v @param {string} [code] */
const att = (v, code = "VJ_RUNUP") =>
  v === null
    ? {
        valid: false,
        value: null,
        unit: "cm",
        confidence: "RED",
        rejectKind: "foul",
        reasons: [{ code }],
        method: null,
        audit: [{ code, valid: false }],
        atMs: Date.UTC(2026, 11, 25, 5, 0),
      }
    : {
        valid: true,
        value: v,
        unit: "cm",
        confidence: "GREEN",
        reasons: [],
        method: { code: "METHOD_VJUMP" },
        audit: [],
        atMs: Date.UTC(2026, 11, 25, 5, 5),
      };
test("the test page: the best of the attempts is marked; when all are used Start is off, and Retake with a reason frees one", async ({
  page,
  watch,
}) => {
  const hist = [att(31.5), att(null), att(34.2)];
  await loadState(
    page,
    seedState({
      lang: "en",
      testKey: "vertical_jump",
      results: { "1:vertical_jump": { ...att(34.2), attemptsHistory: hist } },
    }),
  );
  await expect(page.locator(".hp2-tries .best")).toContainText("34.2");
  await expect(page.locator("#btnOpenCamera")).toBeDisabled();
  await expect(page.locator("#attemptsFull")).toBeVisible();
  await shot(page, "page-full");
  await shot(page, "page-list");
  await page.locator('[data-act="attempt"][data-n="2"]').click();
  await page.locator("#btnRetakeLast").click();
  await page.locator('[data-act="retakeReason"][data-c="RETAKE_INTERRUPTED"]').click();
  await page.locator('[data-act="retakeConfirm"]').click();
  await expect(page.locator("#btnOpenCamera")).toBeEnabled();
  await expect(page.locator("#btnOpenCamera")).toContainText("Start attempt 3");
  await expect(page.locator("#attemptsAwaiting")).toContainText("Attempt 2");
  expect(watch.errors).toEqual([]);
});
for (const lang of /** @type {const} */ (["en", "hi"]))
  test(`the test page, nothing recorded yet (${lang})`, async ({ page }) => {
    await loadState(page, seedState({ lang, testKey: "vertical_jump", results: {} }));
    await expect(page.locator(".hp2-step")).toHaveCount(5);
    await expect(page.locator(".hp2-tries li")).toHaveCount(3);
    await expect(page.locator('[data-act="manualfromcell"]')).toHaveCount(0);
    await shot(page, `page-${lang}`);
  });
for (const key of ["height", "weight", "vertical_jump"])
  test(`${key}: the test page uses only the shared text sizes`, async ({ page }) => {
    await loadState(
      page,
      seedState({
        lang: "en",
        testKey: key,
        results:
          key === "vertical_jump"
            ? { "1:vertical_jump": { ...att(31.5), attemptsHistory: [att(31.5), att(null)] } }
            : {},
      }),
    );
    if (key === "weight") {
      await page.evaluate(() => /** @type {HTMLElement|null} */ (document.querySelector('[data-act="back"]'))?.click());
      await page.locator('[data-act="open"][data-t="weight"]').first().click();
    }
    await expect(page.locator(".hp2 h1")).toBeVisible();
    for (const d of await page.locator(".hp2 details > summary").all()) await d.click();
    await expectSharedSizes(page, ".hp2");
  });
