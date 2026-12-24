// A vertical jump recorded and measured in a real browser: a drawn wall with an A4 sheet, a scripted skeleton with a KNOWN rise, no person.
// The script time is painted into the picture as light and dark cells, so the skeleton is the right one in the live pass and again when the saved clip is read frame by frame.
import { test, expect } from "../helpers/fixtures.mjs";
import { installFakePose, jumpScenario } from "../helpers/fakePose.mjs";
import { seedState, heightResult, loadState } from "../helpers/seed.mjs";
import { STATE_KEY } from "../helpers/app.mjs";

test.use({ serviceWorkers: "block" });
test.setTimeout(150_000);

/** The highest picture is up to half a frame from the top of the jump, and the camera of a test PC gives 20 to 28 pictures a second. Five runs on 25 Dec 2026 read 34.1 to 34.8 for a true 35. */
const TOL_CM = 1.5;
const STATURE_CM = 160, PX_PER_CM = 4, RISE_CM = 35;
const scenario = (/** @type {boolean} */ jumps) => jumpScenario({ statureCm: STATURE_CM, pxPerCm: PX_PER_CM, sideOn: true, armAt: 2, armDur: 0.6, dipAt: jumps ? 6 : 900, dipDur: 0.4, dipDepthCm: 14, upDur: 0.25, riseCm: RISE_CM, absorbDepthCm: 8, absorbDur: 0.5, jitterPx: 0 });

/** The drawn camera and the clock in the picture. @param {import("@playwright/test").Page} page @param {{jumps?: boolean, sheet?: boolean}} [o] */
async function drawnCamera(page, { jumps = true, sheet = true } = {}) {
  await installFakePose(page, scenario(jumps));
  await page.addInitScript(({ hasSheet, k }) => {
    const W = 720, H = 1280, BITS = 14, w = /** @type {any} */ (window), cellX = (/** @type {number} */ i) => 20 + i * 48;
    const clock = () => (w.__jumpStart ? Math.min(2 ** BITS - 1, Math.round((performance.now() - w.__jumpStart) / 10)) : 0);
    const draw = (/** @type {CanvasRenderingContext2D} */ x) => {
      x.fillStyle = "#8a8f96"; x.fillRect(0, 0, W, H);
      for (let i = 0; i < 60; i++) { x.fillStyle = i % 2 ? "#6b7078" : "#a4a9b0"; x.fillRect((i * 197) % 700 - 20, (i * 331) % 1200 - 20, 18 + (i * 7) % 40, 10 + (i * 11) % 50); }
      if (hasSheet) { x.fillStyle = "#8a8f96"; x.fillRect(60, 560, 144, 180); x.fillStyle = "#fff"; x.fillRect(90, 590, 21 * k, 29.7 * k); }
      const c = clock(); for (let i = 0; i < BITS; i++) { x.fillStyle = (c >> i) & 1 ? "#fff" : "#000"; x.fillRect(cellX(i), H - 44, 48, 44); }
    };
    navigator.mediaDevices.getUserMedia = async () => { const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const x = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d")); draw(x); setInterval(() => draw(x), 33); return cv.captureStream(30); };
    const small = document.createElement("canvas"); small.width = BITS; small.height = 1; const sx = /** @type {CanvasRenderingContext2D} */ (small.getContext("2d", { willReadFrequently: true }));
    let n = 0;
    w.__e2ePose = (/** @type {HTMLVideoElement} */ video) => {
      const vw = video.videoWidth, vh = video.videoHeight, q = vw / W; if (!vw) return { landmarks: [], segmentationMasks: [] };
      for (let i = 0; i < BITS; i++) sx.drawImage(video, (cellX(i) + 14) * q, vh - 32 * q, 20 * q, 20 * q, i, 0, 1, 1);
      const d = sx.getImageData(0, 0, BITS, 1).data; let c = 0; for (let i = 0; i < BITS; i++) if (d[i * 4] > 127) c |= 1 << i;
      w.__e2e.calls++; return { landmarks: [w.e2eJumpLandmarks(w.__e2e.scenario, c / 100, vw, vh, n++)], segmentationMasks: [] };
    };
    setInterval(() => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: 90, gamma: 0 })), 100);
  }, { hasSheet: sheet, k: PX_PER_CM });
}

/** Opens the camera, ticks the statements, and starts the recording. @param {import("@playwright/test").Page} page */
async function record(page) {
  await loadState(page, seedState({ lang: "en", testKey: "vertical_jump", results: heightResult(STATURE_CM) }));
  await page.getByRole("button", { name: /^Start/ }).first().click();
  await page.waitForFunction(() => /** @type {any} */ (window).__e2e.calls > 5, null, { timeout: 30_000 });
}
/** @param {import("@playwright/test").Page} page */
const stored = page => page.evaluate(k => JSON.parse(localStorage.getItem(k) || "{}").results["1:vertical_jump"], STATE_KEY);

test("a scripted 35 cm jump, scale from the A4 sheet the app finds: read within 1.5 cm, video kept", async ({ page, watch }) => {
  await drawnCamera(page); await record(page);
  await expect.poll(() => page.evaluate(k => { const c = (JSON.parse(localStorage.getItem(k) || "{}").calib || {}).vertical_jump; return c && c.cmPerPx ? c.cmPerPx * 4 : 0; }, STATE_KEY), { timeout: 20_000 }).toBeCloseTo(1, 1);
  await page.evaluate(() => { for (const id of ["declAth", "declCoach"]) { const c = /** @type {HTMLInputElement} */ (document.getElementById(id)); c.checked = true; c.dispatchEvent(new Event("change")); } });
  await page.evaluate(() => { document.getElementById("btnStartCapture")?.click(); });
  await expect(page.locator("#jrGo")).toBeVisible();
  await page.evaluate(() => { /** @type {any} */ (window).__jumpStart = performance.now(); document.getElementById("jrGo")?.click(); });
  await expect(page.locator("#jgTitle")).toContainText("Now jump", { timeout: 15_000 });
  await expect.poll(() => stored(page), { timeout: 90_000 }).toBeTruthy();
  const r = await stored(page);
  expect(r.valid).toBe(true); expect(Math.abs(r.value - RISE_CM)).toBeLessThanOrEqual(TOL_CM);
  expect(r.video.sizeBytes).toBeGreaterThan(10_000); expect(watch.errors).toEqual([]);
});
