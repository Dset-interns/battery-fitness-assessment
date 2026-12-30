// The vertical jump end to end: a scripted figure stands, raises the arm, holds it and jumps with a KNOWN rise
// (helpers/fakePose.mjs). The app guides it, reads the saved clip frame by frame and takes the size from the height.
import { cameraBrowser } from "../../helpers/camera.mjs";
import { test, expect } from "../../helpers/fixtures.mjs";
import { STATE_KEY } from "../../helpers/app.mjs";
import { seedState, heightResult, loadState, storedVideoSize } from "../../helpers/seed.mjs";
import { installFakePose, jumpScenario, pressStartAnchored } from "../../helpers/fakePose.mjs";
import { expectRoundBack, expectSharedSizes } from "../../helpers/look.mjs";
import { expectCameraGoodEnough, tickDeclaration, waitForCaptureEnd } from "../../helpers/capture.mjs";

test.use(cameraBrowser({ ownPose: true }));
test.setTimeout(150_000); // 15 s of recording, then the clip is read again at a fraction of real time (new since the clip is measured and not the live pass)

const STATURE_CM = 170,
  PX_PER_CM = 2.4;

/** @param {{riseCm?: number, sideOn?: boolean, jitterPx?: number}} o */
const scenario = o =>
  jumpScenario({
    statureCm: STATURE_CM,
    pxPerCm: PX_PER_CM,
    sideOn: o.sideOn ?? true,
    armAt: 3.0,
    armDur: 0.8,
    dipAt: 8.0,
    dipDur: 0.5,
    dipDepthCm: 14,
    upDur: 0.25,
    riseCm: o.riseCm ?? 38,
    absorbDepthCm: 8,
    absorbDur: 0.5,
    jitterPx: o.jitterPx ?? 0,
  });

/**
 * Plays one attempt: test page, camera set-up, round record button, the scripted standing reach and jump, until the
 * result is there.
 * @param {import("@playwright/test").Page} page
 * @param {"en"|"hi"} lang
 * @param {import("../../helpers/fakePose.mjs").JumpScenario} sc
 * @param {{guided?: boolean, height?: boolean}} [o]  guided: the guide sees every step done and ends the recording
 *   itself; height: the athlete's height was measured before, it gives the size
 */
async function playJump(page, lang, sc, { guided = false, height = true } = {}) {
  await installFakePose(page, sc, { drawnCamera: true });
  const state = seedState({ lang, testKey: "vertical_jump", results: height ? heightResult(STATURE_CM) : {} });
  await loadState(page, state);
  await page.locator("#btnOpenCamera").click();
  await expectCameraGoodEnough(page);
  await page.waitForFunction(() => /** @type {any} */ (window).__e2e.calls > 5, null, { timeout: 30_000 });
  await expect(page.locator("#hsPill")).toContainText(height ? { en: "Ready", hi: "तैयार" }[lang] : "Height missing");
  await expect(page.locator("#hsDone"), "no recording before the declaration").toBeDisabled();
  await expectRoundBack(page, "#hsBack");
  await expectSharedSizes(page, ".hs-top, .hs-sheet, .hs-bar");
  await tickDeclaration(page);
  await page.locator("#hsDone").click();
  await expect(page.locator("#jrGo")).toBeVisible();
  await expectRoundBack(page, "#jrCancel");
  await expectSharedSizes(page, ".jr");
  await pressStartAnchored(page);
  if (guided && height && lang === "en") {
    await expect(page.locator("#jgTitle")).toContainText("Keep your hand up", { timeout: 15_000 });
    await expectRoundBack(page, "#jgCancel");
    await expectSharedSizes(page, ".jg");
    await expect(page.locator("#jgTitle")).toContainText("Now jump", { timeout: 15_000 });
  }
  // the clip must reach the 15 s minimum; the scripted athlete stands still from the landing on. When the guide has
  // seen every step it ends the recording by itself
  // at the minimum; when it has not (front-on, no standing reach) the assessor presses Stop, here once script time is
  // past 17 s.
  if (!guided) {
    await page.waitForFunction(() => /** @type {any} */ (window).__e2e.lastS > 17, null, { timeout: 40_000 });
    await page.locator("#jgStop").click();
  }
  await waitForCaptureEnd(page, 90_000); // the clip is read again, slower than real time, before the result is there
}

/** @param {import("@playwright/test").Page} page */
async function storedJump(page) {
  const state = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY);
  return state.results["1:vertical_jump"];
}

/**
 * The highest fingertip is read as the middle of the three highest of the clip, 33 ms apart: up to 0.55 cm under the
 * true top. Read on 31 Dec 2026: 37.6 and 37.9 for a true 38.0. This checks the arithmetic and the way of the signal, not how well
 * the pose model sees a real athlete.
 */
const TOL_CM = 1.0;

/**
 * Green, or amber for the frame rate ALONE. The jump needs an effective frame rate of at least 30 fps for green
 * (MIN_FPS_FOR_GREEN), measured as 1000 over
 * the median gap of the analysed frame times. Chrome's fake camera delivers 30 fps, and the measured value comes out
 * 29.9 or 30.0 from run to run, so the
 * result is green or amber on the page's own cap, the reason FRAME_RATE_LOW (see the report: a nominal 30 fps camera
 * cannot be told apart from 29.9). Nothing else may cap it: no side-on, no video-quality and no device-tier reason,
 * no disagreement of the fingertip and the ankles.
 * @param {{confidence: string, reasons: Array<{code: string}>}} r
 */
function expectGreenOrOnlyFrameRateCap(r) {
  if (r.confidence === "GREEN") {
    expect(r.reasons).toEqual([]);
    return;
  }
  expect(r.confidence).toBe("AMBER");
  expect(r.reasons.map(x => x.code)).toEqual(["FRAME_RATE_LOW"]);
}

/** The codes of a stored result's reasons. @param {{reasons: Array<{code: string}>}} r */
const codesOf = r => r.reasons.map(x => x.code);

for (const lang of /** @type {const} */ (["en", "hi"])) {
  test(`vertical jump: a 38 cm rise with the size from the measured height is read within ${TOL_CM} cm, green, side-on (${lang})`, async ({
    page,
    watch,
  }) => {
    await playJump(page, lang, scenario({ riseCm: 38 }), { guided: true });
    const r = await storedJump(page);
    expect(r.valid, "attempt accepted").toBe(true);
    expect(r.unit).toBe("cm");
    expect(Math.abs(r.value - 38), `read ${r.value} cm for a true 38 cm`).toBeLessThanOrEqual(TOL_CM);
    expectGreenOrOnlyFrameRateCap(r);
    expect(r.method.code).toBe("METHOD_VJUMP");
    // the clip is measured (src/tests/vertical-jump/analysis.js), so what was found is in the attempt's analysis
    // numbers and in the method, not in an audit line of the live pass
    expect(r.meta.analysis.airRuns, "one jump found").toBe(1);
    // In the air for 0.557 s, of which the ankles are over the 2.6 % of the body size that counts as off the floor
    // (3.45 cm) for 0.531 s; from the first frame there to the last, so up to two frames (67 ms) less, and a little
    // for the clip's own time stamps
    expect(r.method.params.flightMs).toBeGreaterThan(450);
    expect(r.method.params.flightMs).toBeLessThan(535);
    expect(r.meta.camW).toBeGreaterThanOrEqual(1280);
    expect(await storedVideoSize(page, r.video.key), "the attempt's video is in the media store, whole").toBe(
      r.video.sizeBytes,
    );

    const text = await page.evaluate(() => document.body.innerText);
    expect(text, "the attempt must be accepted, not rejected").not.toMatch(/ATTEMPT REJECTED|अस्वीकृत/i);
    const shown = r.value
      .toFixed(1)
      .replace(/\.0$/, "(\\.0)?")
      .replace(/(\d)\.(\d)/, "$1\\.$2"); // a whole number is shown without ".0"
    expect(text).toMatch(new RegExp(`\\b${shown}\\b`));
    await page.locator("#savedChecks > summary").click();
    await expect(page.locator("#savedChecks .jgr").first(), "what was checked is listed").toBeVisible();
    await expectSharedSizes(page, ".ks-wrap");
    await page.evaluate(k => {
      const s = JSON.parse(localStorage.getItem(k) || "{}");
      s.route = "report";
      localStorage.setItem(k, JSON.stringify(s));
    }, STATE_KEY);
    await page.reload();
    await expect(page.locator(".recsheet")).toBeVisible();
    const row = await page
      .locator(".recsheet .rec-r", { hasText: lang === "hi" ? /वर्टिकल/ : /Vertical Jump/i })
      .first()
      .innerText();
    expect(row, "the report row shows the height with its unit").toMatch(new RegExp(`${shown}\\s*cm`));
    expect(watch.errors).toEqual([]);
  });
}

test("vertical jump: without a measured height the set-up says so, the size comes from the age, and the result is never green (en)", async ({
  page,
  watch,
}) => {
  await playJump(page, "en", scenario({ riseCm: 30 }), { guided: true, height: false });
  const r = await storedJump(page);
  expect(r.valid).toBe(true);
  expect(r.confidence).toBe("AMBER");
  expect(codesOf(r)).toEqual(["NO_TAPE_REFERENCE_AGE"]);
  const share = r.reasons[0].params.cm / STATURE_CM; // the size is off by as much as the height from the age is
  expect(Math.abs(r.value - 30 * share), `read ${r.value} cm`).toBeLessThanOrEqual(TOL_CM);
  await expect(page.locator("#savedWhy"), "the saved screen shows the reason in words").toContainText("height");
  expect(watch.errors).toEqual([]);
});

test("vertical jump: seen from the front (not side-on) is capped at amber and says so; the number is still read (en)", async ({
  page,
  watch,
}) => {
  await playJump(page, "en", scenario({ riseCm: 38, sideOn: false }));
  const r = await storedJump(page);
  expect(r.valid).toBe(true);
  expect(Math.abs(r.value - 38), `read ${r.value} cm for a true 38 cm`).toBeLessThanOrEqual(TOL_CM);
  expect(r.confidence, "everything else as in the green test, but front-on").toBe("AMBER");
  // the guide waits for side-on, so nobody was seen standing ready: the size is less sure too
  expect(codesOf(r)).toEqual(["NOT_SIDE_ON", "VJ_SIZE_UNSURE"]);
  expect(r.reasons[0].params.share).toBe(0);
  await expect(page.locator("#savedWhy")).toContainText("side-on in only 0% of the frames");
  expect(watch.errors).toEqual([]);
});

test("vertical jump: a small deterministic jitter of the landmarks (1.5 px) is read within 2.5 cm (en)", async ({
  page,
  watch,
}) => {
  await playJump(page, "en", scenario({ riseCm: 38, jitterPx: 1.5 }), { guided: true });
  const r = await storedJump(page);
  expect(r.valid).toBe(true);
  // 1.5 px is 0.6 cm; it enters the standing reach (median of a window), the apex (mean of two samples) and the
  // scale, so a few tenths to about 1 cm
  expect(Math.abs(r.value - 38), `read ${r.value} cm for a true 38 cm`).toBeLessThanOrEqual(2.5);
  expect(watch.errors).toEqual([]);
});

test("vertical jump: no standing reach before the jump is refused, gives no number and uses no attempt (en)", async ({
  page,
  watch,
}) => {
  const sc = scenario({ riseCm: 38 });
  sc.armAt = 12; // the arm only goes up after the jump
  await playJump(page, "en", sc);
  const r = await storedJump(page);
  expect(r.valid).toBe(false);
  expect(r.value).toBeNull();
  expect(codesOf(r)).toEqual(["VJ_NO_STANDING_REACH"]);
  expect(
    r.rejectKind,
    "the app's own reading, not a foul somebody saw: no attempt is used (owner decision 27 Dec 2026)",
  ).toBe("nothing");
  expect(r.method).toBeNull();
  expect(watch.errors).toEqual([]);
});
