// The 30 m run on a slow device. The live loop is held for 330 ms on every camera frame, so it sees about 3 of the 30 frames a second, as a phone does whose
// pose model cannot keep up near the finish. The saved clip has all the frames: the time comes from there and must be as right as on a fast device.
// When the clip cannot be read again the live time stands, amber, and the result says so. Same synthetic clip as camera-sprint.spec.mjs, no person in it.
import { test, expect } from "../helpers/fixtures.mjs";
import { ensureFakeCameras, SPRINT, SPRINT_TRUE_TIME_S } from "../../tools/fixtures/fake_camera.mjs";
import { STATE_KEY } from "../helpers/app.mjs";
import { installTestKeystore } from "../helpers/keystore.mjs";
import { recordSprint } from "../helpers/capture.mjs";

const { sprint } = ensureFakeCameras();
test.use({
  permissions: ["camera"],
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${sprint}`, "--autoplay-policy=no-user-gesture-required"] },
});
test.setTimeout(180_000);

/** How long every live frame holds the page while recording, and every frame of the saved clip (ms). */
const LIVE_HOLD_MS = 330, CLIP_HOLD_MS = 50;

const seed = () => ({
  lang: "en", route: "cell", sequencing: "ATHLETE_WISE", cameraDistanceM: 2.5, lastRefCm: 29.7, boxZeroCm: 23, calib: {}, assessor: "Test Assessor",
  trackLines: { sprint_30m: { startX: SPRINT.startX, finishX: SPRINT.finishX } },
  athletes: [{ id: 1, name: "Sample Athlete", age: 16, gender: "M", consent: { v: 2, at: Date.now(), signer: "Sample Athlete", rel: "self", minor: false, items: { assess: true, video: true, data: true, parent_height: false, location: false } } }],
  selectedAthleteId: 1, selectedTestKey: "sprint_30m", results: {}, session: { mode: "COACH", athleteIds: [1], startedAt: Date.now(), date: new Date().toISOString().slice(0, 10) },
});

/** @param {import("@playwright/test").Page} page @param {{clipBroken: boolean}} o @returns {Promise<any>} the stored result */
async function run(page, { clipBroken }) {
  await page.addInitScript(({ live, clip, broken }) => {
    const real = HTMLVideoElement.prototype.requestVideoFrameCallback, w = /** @type {any} */ (window);
    const recStart = MediaRecorder.prototype.start;
    MediaRecorder.prototype.start = function (/** @type {number|undefined} */ slice) { w.__recording = true; return recStart.call(this, slice); };
    HTMLVideoElement.prototype.requestVideoFrameCallback = function (cb) {
      const isClip = String(this.src || "").startsWith("blob:");
      if (isClip && broken) throw new Error("this test makes the clip unreadable");
      return real.call(this, (now, md) => {
        const t0 = performance.now(), hold = isClip ? clip : w.__recording ? live : 0;
        cb(now, md);
        while (performance.now() - t0 < hold);      // the page is busy, as with a slow pose model
      });
    };
  }, { live: LIVE_HOLD_MS, clip: CLIP_HOLD_MS, broken: clipBroken });
  await installTestKeystore(page);
  await page.goto("/index.html");
  await page.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), /** @type {const} */ ([STATE_KEY, seed()]));
  await page.reload();
  await recordSprint(page);
  const state = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY);
  const r = state.results["1:sprint_30m"];
  console.log(JSON.stringify({ value: r.value, confidence: r.confidence, reasons: r.reasons, analysis: r.meta.analysis, fps: r.meta.fpsEffective, take: r.meta.take, trueS: SPRINT_TRUE_TIME_S }));
  return r;
}

test("a slow live loop does not change the 30 m time: it is read from the saved clip", async ({ page, watch }) => {
  const r = await run(page, { clipBroken: false });
  expect(r.valid).toBe(true);
  expect(Math.abs(r.value - SPRINT_TRUE_TIME_S), `time ${r.value} s against the clip's true ${SPRINT_TRUE_TIME_S.toFixed(2)} s`).toBeLessThan(0.35);
  expect(r.meta.analysis?.source, "the time is from the saved clip").toBe("clip");
  expect(r.reasons.map((/** @type {{code: string}} */ x) => x.code), "nobody is in the clip, so the motion centre stands in; nothing else is wrong").toEqual(["FINISH_FROM_MOTION_CENTRE"]);
  expect(watch.errors).toEqual([]);
});

test("a clip that cannot be read again: the live time stands, never green, and the result says so", async ({ page }) => {
  const r = await run(page, { clipBroken: true });
  expect(r.meta.analysis?.source).toBe("live");
  if (r.valid) { expect(r.confidence).toBe("AMBER"); expect(r.reasons.map((/** @type {{code: string}} */ x) => x.code)).toContain("TIMED_LIVE"); }
});
