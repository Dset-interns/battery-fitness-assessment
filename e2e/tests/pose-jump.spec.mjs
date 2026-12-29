// Standing vertical jump end to end with a scripted skeleton (see helpers/fakePose.mjs): the camera is Chrome's fake
// camera (1280x720, 30 fps),
// the pose is a synthetic figure that holds the arm up (standing reach), dips, and jumps with a KNOWN rise.
import { test, expect } from "../helpers/fixtures.mjs";
import { ensureFakeCameras } from "../../tools/fixtures/fake_camera.mjs";
import { STATE_KEY } from "../helpers/app.mjs";
import { seedState, heightResult, loadState, storedVideoSize } from "../helpers/seed.mjs";
import { installFakePose, jumpScenario, pressStartAnchored } from "../helpers/fakePose.mjs";
import { expectCameraGoodEnough, tickDeclaration, waitForCaptureEnd } from "../helpers/capture.mjs";

const { idle } = ensureFakeCameras();
test.use({
  permissions: ["camera"],
  serviceWorkers: "block",
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-video-capture=${idle}`,
      "--autoplay-policy=no-user-gesture-required",
    ],
  },
});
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

/** The camera shows a wall with an A4 sheet of the figure's scale. @param {import("@playwright/test").Page} page */
const drawSheet = page =>
  page.addInitScript(k => {
    const W = 1280,
      H = 720;
    HTMLVideoElement.prototype.getVideoPlaybackQuality = () =>
      /** @type {any} */ ({ totalVideoFrames: Math.round(performance.now() * 0.03), droppedVideoFrames: 0 }); // a busy test PC draws fewer than 30; the camera check is not what is tested here (as in jump-recording.spec.mjs)
    navigator.mediaDevices.getUserMedia = async () => {
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      const x = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
      let n = 0;
      const draw = () => {
        x.fillStyle = "#8a8f96";
        x.fillRect(0, 0, W, H);
        for (let i = 0; i < 420; i++) {
          x.fillStyle = ["#23272d", "#4a4f57", "#6b7078", "#9aa0a8"][i % 4];
          x.fillRect(((i * 197) % 1270) - 10, ((i * 331) % 710) - 10, 10 + ((i * 7) % 26), 8 + ((i * 11) % 22));
        }
        x.fillStyle = "#8a8f96";
        x.fillRect(260, 280, 21 * k + 60, 29.7 * k + 60);
        x.fillStyle = "#fff";
        x.fillRect(290, 310, 21 * k, 29.7 * k);
        x.fillStyle = n++ % 2 ? "#000" : "#111";
        x.fillRect(0, H - 8, 8, 8);
      };
      draw();
      setInterval(draw, 33);
      setInterval(
        () => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: 90, gamma: 0 })),
        100,
      );
      return cv.captureStream(30);
    };
  }, PX_PER_CM);

/**
 * Plays one attempt: test page, camera set-up, round record button, the scripted standing reach and jump, until the
 * result is there.
 * @param {import("@playwright/test").Page} page
 * @param {"en"|"hi"} lang
 * @param {import("../helpers/fakePose.mjs").JumpScenario} sc
 * @param {{sheet: boolean, guided?: boolean}} o  guided: the guide sees every step done and ends the recording
 * itself; sheet: an A4 sheet of the figure's scale is on the wall in the picture and the app finds it, otherwise the
 * scale comes from the Height result
 */
async function playJump(page, lang, sc, o) {
  await installFakePose(page, sc);
  if (o.sheet) await drawSheet(page);
  const state = seedState({ lang, testKey: "vertical_jump", results: heightResult(STATURE_CM), calib: {} });
  await loadState(page, state);
  await page.locator("#btnOpenCamera").click();
  await expectCameraGoodEnough(page);
  await page.waitForFunction(() => /** @type {any} */ (window).__e2e.calls > 5, null, { timeout: 30_000 });
  if (o.sheet)
    await expect(page.locator("#hsPill")).toContainText(lang === "hi" ? "A4 शीट मिल गई" : "A4 sheet found", {
      timeout: 20_000,
    }); // the app finds the sheet itself; a saved scale alone is not enough any more (user, 27 Dec 2026)
  await expect(page.locator("#hsDone"), "no recording before the declaration").toBeDisabled();
  await tickDeclaration(page);
  await page.locator("#hsDone").click();
  if (!o.sheet) await page.locator("#hsDone").click(); // without a scale the first press only says what that means (jump-recording.spec.mjs)
  await expect(page.locator("#jrGo")).toBeVisible();
  await pressStartAnchored(page);
  // the clip must reach the 15 s minimum; the scripted athlete stands still from the landing on. When the guide has
  // seen every step it ends the recording by itself
  // at the minimum; when it has not (front-on, no standing reach) the assessor presses Stop, here once script time is
  // past 17 s.
  if (!o.guided) {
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
 * The tolerance on the jump height, in centimetres, and why. With the scale exact (an A4 sheet of the figure's true
 * cm per pixel, or a Height
 * result and the page's own 0.78 shoulder-to-ankle proportion, which the figure obeys) the only error left is the
 * frame grid: the apex is read as
 * the middle of the three highest fingertip samples of the clip, 33 ms apart, and a body in free fall is up to (1/2)
 * g (0.0167 s)^2 = 0.14 cm below its apex at the
 * nearest sample and up to 0.55 cm at the second nearest. Runs on 25 Dec 2026 read 37.5 to 37.8 for a true 38.0. One
 * centimetre is about twice that and a
 * third of the 3 cm the standing-reach hold may drift (STANDING_REACH_MAX_DRIFT_CM), which is the worst the code
 * itself allows.
 * This checks the arithmetic and the signal chain, not how well a real pose model sees a real athlete (that error is
 * outside what a scripted
 * skeleton can show).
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
  test(`vertical jump: a 38 cm rise with the A4 sheet as reference is read within ${TOL_CM} cm, green, side-on (${lang})`, async ({
    page,
    watch,
  }) => {
    await playJump(page, lang, scenario({ riseCm: 38 }), { sheet: true, guided: true });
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

test("vertical jump: with no A4 sheet the scale comes from the Height result; the same 30 cm rise is read, but never green (en)", async ({
  page,
  watch,
}) => {
  await playJump(page, "en", scenario({ riseCm: 30 }), { sheet: false, guided: true });
  const r = await storedJump(page);
  expect(r.valid).toBe(true);
  expect(Math.abs(r.value - 30), `read ${r.value} cm for a true 30 cm`).toBeLessThanOrEqual(TOL_CM);
  expect(r.confidence, "no measured reference for the station: amber").toBe("AMBER");
  expect(codesOf(r), "KI-006: it says why: the scale came from the athlete's Height result").toEqual([
    "NO_TAPE_REFERENCE",
  ]);
  expect(r.reasons[0].params.cm).toBeGreaterThan(100);
  await expect(page.locator("#savedWhy"), "and the saved screen shows the reason in words").toContainText(
    "scale comes from the athlete's height",
  );
  expect(watch.errors).toEqual([]);
});

test("vertical jump: seen from the front (not side-on) is capped at amber and says so; the number is still read (en)", async ({
  page,
  watch,
}) => {
  await playJump(page, "en", scenario({ riseCm: 38, sideOn: false }), { sheet: true });
  const r = await storedJump(page);
  expect(r.valid).toBe(true);
  expect(Math.abs(r.value - 38), `read ${r.value} cm for a true 38 cm`).toBeLessThanOrEqual(TOL_CM);
  expect(r.confidence, "everything else as in the green test, but front-on").toBe("AMBER");
  expect(codesOf(r)).toEqual(["NOT_SIDE_ON"]);
  expect(r.reasons[0].params.share).toBe(0);
  await expect(page.locator("#savedWhy")).toContainText("only 0% of the frames were side-on");
  expect(watch.errors).toEqual([]);
});

test("vertical jump: a small deterministic jitter of the landmarks (1.5 px) is read within 2.5 cm (en)", async ({
  page,
  watch,
}) => {
  await playJump(page, "en", scenario({ riseCm: 38, jitterPx: 1.5 }), { sheet: true, guided: true });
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
  await playJump(page, "en", sc, { sheet: true });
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
