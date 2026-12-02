// Standing vertical jump end to end with a scripted skeleton (see helpers/fakePose.mjs): the camera is Chrome's fake camera (1280x720, 30 fps),
// the pose is a synthetic figure that holds the arm up (standing reach), dips, and jumps with a KNOWN rise.
import { test, expect } from "../helpers/fixtures.mjs";
import { ensureFakeCameras } from "../../tools/fixtures/fake_camera.mjs";
import { STATE_KEY } from "../helpers/app.mjs";
import { seedState, heightResult, loadState, storedVideoSize } from "../helpers/seed.mjs";
import { installFakePose, jumpScenario, pressStartAnchored } from "../helpers/fakePose.mjs";

const { idle } = ensureFakeCameras();
test.use({
  permissions: ["camera"],
  serviceWorkers: "block",
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${idle}`, "--autoplay-policy=no-user-gesture-required"] },
});
test.setTimeout(90_000);

const STATURE_CM = 170, PX_PER_CM = 2.4;

/** @param {{riseCm?: number, sideOn?: boolean, jitterPx?: number}} o */
const scenario = o => jumpScenario({
  statureCm: STATURE_CM, pxPerCm: PX_PER_CM, sideOn: o.sideOn ?? true, armAt: 3.0, armDur: 0.8, dipAt: 8.0, dipDur: 0.5, dipDepthCm: 14, upDur: 0.25,
  riseCm: o.riseCm ?? 38, absorbDepthCm: 8, absorbDur: 0.5, jitterPx: o.jitterPx ?? 0,
});

/**
 * Plays one attempt: capture screen, Start, the scripted standing reach and jump, Stop after the athlete has stood still again.
 * @param {import("@playwright/test").Page} page
 * @param {"en"|"hi"} lang
 * @param {import("../helpers/fakePose.mjs").JumpScenario} sc
 * @param {{tape: boolean}} o  tape: a measured scale reference is saved for the station (as the app saves one), otherwise the scale comes from the Height result
 */
async function playJump(page, lang, sc, o) {
  await installFakePose(page, sc);
  const now = Date.now();
  /** @type {Record<string, object>} */
  const calib = o.tape ? { vertical_jump: { cmPerPx: 1 / PX_PER_CM, refCm: 100, refPx: 100 * PX_PER_CM, method: "tape", frameW: 1280, frameH: 720, at: now } } : {};
  const state = seedState({ lang, testKey: "vertical_jump", results: heightResult(STATURE_CM), calib });
  if (o.tape) /** @type {any} */ (state.calib).vertical_jump.session = String(state.session.startedAt);      // a reference belongs to the session it was set in
  await loadState(page, state);
  await page.getByRole("button", { name: /start capture|कैप्चर/i }).first().click();
  await expect(page.locator("#btnRecToggle")).toBeVisible();
  await expect(page.locator("#vidQuality")).toContainText(/1280×720/, { timeout: 15_000 });
  await expect(page.locator("#vidQuality")).not.toContainText(/cannot record|रिकॉर्ड नहीं कर सकता/);
  await page.waitForFunction(() => /** @type {any} */ (window).__e2e.calls > 5, null, { timeout: 30_000 });
  await page.evaluate(() => { for (const id of ["declAth", "declCoach"]) { const c = /** @type {HTMLInputElement} */ (document.getElementById(id)); c.checked = true; c.dispatchEvent(new Event("change")); } });
  await expect(page.locator("#btnRecToggle")).toBeEnabled();
  await pressStartAnchored(page);
  // the clip must reach the 15 s minimum; the scripted athlete stands still from the landing on. Stop once script time is past 17 s.
  await page.waitForFunction(() => /** @type {any} */ (window).__e2e.lastS > 17, null, { timeout: 40_000 });
  await expect(page.locator("#btnRecToggle")).toBeEnabled();
  await page.locator("#btnRecToggle").click();
  await expect(page.locator("#btnRecToggle")).toHaveCount(0, { timeout: 20_000 });
}

/** @param {import("@playwright/test").Page} page */
async function storedJump(page) {
  const state = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY);
  return state.results["1:vertical_jump"];
}

/**
 * The tolerance on the jump height, in centimetres, and why. With the scale exact (a tape reference of the figure's true cm per pixel, or a Height
 * result and the page's own 0.78 shoulder-to-ankle proportion, which the figure obeys) the only error left is the frame grid: the apex is read as
 * the mean of the two highest fingertip samples, 33 ms apart, and a body in free fall is up to (1/2) g (0.0167 s)^2 = 0.14 cm below its apex at the
 * nearest sample and about twice that for the mean of two. The probe run reads 37.7 for a true 38.0. One centimetre is three times that and ten
 * times smaller than the 3 cm the standing-reach hold may drift (STANDING_REACH_MAX_DRIFT_CM), which is the worst the code itself allows.
 * This checks the arithmetic and the signal chain, not how well a real pose model sees a real athlete (that error is outside what a scripted
 * skeleton can show).
 */
const TOL_CM = 1.0;

/**
 * Green, or amber for the frame rate ALONE. The jump needs an effective frame rate of at least 30 fps for green (MIN_FPS_FOR_GREEN), measured as 1000 over
 * the median gap of the analysed frame times. Chrome's fake camera delivers 30 fps, and the measured value comes out 29.9 or 30.0 from run to run, so the
 * result is green or amber on the page's own cap, the reason FRAME_RATE_LOW (see the report: a nominal 30 fps camera
 * cannot be told apart from 29.9). Nothing else may cap it: no side-on, no video-quality and no device-tier reason, no disagreement of the fingertip and the ankles.
 * @param {{confidence: string, reasons: Array<{code: string}>}} r
 */
function expectGreenOrOnlyFrameRateCap(r) {
  if (r.confidence === "GREEN") { expect(r.reasons).toEqual([]); return; }
  expect(r.confidence).toBe("AMBER");
  expect(r.reasons.map(x => x.code)).toEqual(["FRAME_RATE_LOW"]);
}

/** The codes of a stored result's reasons. @param {{reasons: Array<{code: string}>}} r */
const codesOf = r => r.reasons.map(x => x.code);

for (const lang of /** @type {const} */ (["en", "hi"])) {
  test(`vertical jump: a 38 cm rise with a tape reference is read within ${TOL_CM} cm, green, side-on (${lang})`, async ({ page, watch }) => {
    await playJump(page, lang, scenario({ riseCm: 38 }), { tape: true });
    const r = await storedJump(page);
    expect(r.valid, "attempt accepted").toBe(true);
    expect(r.unit).toBe("cm");
    expect(Math.abs(r.value - 38), `read ${r.value} cm for a true 38 cm`).toBeLessThanOrEqual(TOL_CM);
    expectGreenOrOnlyFrameRateCap(r);
    expect(r.method.code).toBe("METHOD_VJUMP");
    expect(r.audit.filter((/** @type {any} */ a) => a.code === "AUDIT_JUMP"), "one jump found").toHaveLength(1);
    expect(r.audit[0].params.flightMs).toBeGreaterThan(500); expect(r.audit[0].params.flightMs).toBeLessThan(600);      // a 38 cm rise is 0.56 s in the air
    expect(r.meta.camW).toBeGreaterThanOrEqual(1280);
    expect(await storedVideoSize(page, r.video.key), "the attempt's video is in the media store, whole").toBe(r.video.sizeBytes);

    const text = await page.evaluate(() => document.body.innerText);
    expect(text, "the attempt must be accepted, not rejected").not.toMatch(/ATTEMPT REJECTED|अस्वीकृत/i);
    expect(text).toContain(r.value.toFixed(1));
    await page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k) || "{}"); s.route = "report"; localStorage.setItem(k, JSON.stringify(s)); }, STATE_KEY);
    await page.reload();
    await expect(page.locator(".recsheet")).toBeVisible();
    const row = await page.locator(".recsheet .rec-r", { hasText: lang === "hi" ? /वर्टिकल/ : /Vertical Jump/i }).first().innerText();
    expect(row, "the report row shows the height with its unit").toMatch(new RegExp(`${r.value.toFixed(1).replace(".", "\\.")}\\s*cm`));
    expect(watch.errors).toEqual([]);
  });
}

test("vertical jump: with no tape the scale comes from the Height result; the same 30 cm rise is read, but never green (en)", async ({ page, watch }) => {
  await playJump(page, "en", scenario({ riseCm: 30 }), { tape: false });
  const r = await storedJump(page);
  expect(r.valid).toBe(true);
  expect(Math.abs(r.value - 30), `read ${r.value} cm for a true 30 cm`).toBeLessThanOrEqual(TOL_CM);
  expect(r.confidence, "no measured reference for the station: amber").toBe("AMBER");
  expect(codesOf(r), "KI-006: it says why: the scale came from the athlete's Height result").toEqual(["NO_TAPE_REFERENCE"]);
  expect(r.reasons[0].params.cm).toBeGreaterThan(100);
  await expect(page.locator("#savedWhy"), "and the saved screen shows the reason in words").toContainText("scale comes from the athlete's height");
  expect(watch.errors).toEqual([]);
});

test("vertical jump: seen from the front (not side-on) is capped at amber and says so; the number is still read (en)", async ({ page, watch }) => {
  await playJump(page, "en", scenario({ riseCm: 38, sideOn: false }), { tape: true });
  const r = await storedJump(page);
  expect(r.valid).toBe(true);
  expect(Math.abs(r.value - 38), `read ${r.value} cm for a true 38 cm`).toBeLessThanOrEqual(TOL_CM);
  expect(r.confidence, "everything else as in the green test, but front-on").toBe("AMBER");
  expect(codesOf(r)).toEqual(["NOT_SIDE_ON"]);
  expect(r.reasons[0].params.share).toBe(0);
  await expect(page.locator("#savedWhy")).toContainText("only 0% of the frames were side-on");
  expect(watch.errors).toEqual([]);
});

test("vertical jump: a small deterministic jitter of the landmarks (1.5 px) is read within 2.5 cm (en)", async ({ page, watch }) => {
  await playJump(page, "en", scenario({ riseCm: 38, jitterPx: 1.5 }), { tape: true });
  const r = await storedJump(page);
  expect(r.valid).toBe(true);
  // 1.5 px is 0.6 cm; it enters the standing reach (median of a window), the apex (mean of two samples) and the scale, so a few tenths to about 1 cm
  expect(Math.abs(r.value - 38), `read ${r.value} cm for a true 38 cm`).toBeLessThanOrEqual(2.5);
  expect(watch.errors).toEqual([]);
});

test("vertical jump: no standing reach before the jump is a foul and gives no number (en)", async ({ page, watch }) => {
  const sc = scenario({ riseCm: 38 });
  sc.armAt = 12;      // the arm only goes up after the jump
  await playJump(page, "en", sc, { tape: true });
  const r = await storedJump(page);
  expect(r.valid).toBe(false);
  expect(r.value).toBeNull();
  expect(codesOf(r)).toEqual(["VJ_NO_STANDING_REACH"]);
  expect(r.rejectKind, "a rule foul uses up an attempt").toBe("foul");
  expect(r.method).toBeNull();
  expect(watch.errors).toEqual([]);
});
