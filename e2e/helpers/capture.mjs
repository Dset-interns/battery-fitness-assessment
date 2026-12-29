// The steps every camera test goes through on today's screens, pressed as the assessor presses them:
//   test page -> Start (#btnOpenCamera) -> camera set-up with the two declaration boxes -> Start capture ->
// full-screen camera -> round button (#jrGo) -> recording.
// The old record button (#btnRecToggle) is still in the page and does the work, but it is never shown: the round
// button presses it.
import { expect } from "@playwright/test";

/** @typedef {import("@playwright/test").Page} Page */

/** From the test page to the camera set-up. Nothing can be recorded from there yet. @param {Page} page */
export async function openCamera(page) {
  await page.locator("#btnOpenCamera").click();
  await expect(page.locator(".cam-wrap.hs #hsDone, .gcam:not(.ht) #btnStartCapture")).toBeVisible(); // the new set-up screen, or the older page of a test that has not got it yet
  await expect(page.locator("#jrGo")).toBeHidden();
}

/**
 * Waits until the camera is seen to deliver 1280x720, and that the page does not refuse it.
 * @param {Page} page
 * @param {"1280×720"|"720×1280"} [size]  720×1280: the phone is held upright
 */
export async function expectCameraGoodEnough(page, size = "1280×720") {
  await expect(page.locator("#vidQuality")).toContainText(size, { timeout: 15_000 });
  await expect(page.locator("#vidQuality")).not.toContainText(/or more is needed|या अधिक चाहिए/);
}

/** Ticks the two declaration boxes (athlete or guardian, and coach). @param {Page} page */
export async function tickDeclaration(page) {
  for (const id of ["declAth", "declCoach"]) await page.locator(`#${id}`).check();
}

/**
 * Declaration, then Start capture: the full-screen camera with the round record button. Without the declaration
 * Start capture must not open it.
 * @param {Page} page
 */
export async function confirmAndOpenFullScreen(page) {
  const done = page.locator("#hsDone"),
    isNew = (await done.count()) > 0;
  if (isNew) await expect(done, "Done waits for the declaration").toBeDisabled();
  else await page.locator("#btnStartCapture").click();
  await expect(page.locator("#jrGo"), "no recording before the declaration").toBeHidden();
  await tickDeclaration(page);
  await expect(page.locator("#btnRecToggle"), "the page allows a recording").toBeEnabled();
  await (isNew ? done : page.locator("#btnStartCapture")).click();
  await expect(page.locator("#jrGo")).toBeVisible();
}

/**
 * Waits for the white marker square that starts every loop of the fake camera's clip
 * (tools/fixtures/fake_camera.mjs), so that the run falls inside the recording.
 * @param {Page} page
 */
export async function waitForClipStart(page) {
  await page.waitForFunction(
    () => {
      const v = /** @type {HTMLVideoElement} */ (document.getElementById("camVideo"));
      if (!v || !v.videoWidth) return false;
      const c = document.createElement("canvas");
      c.width = 16;
      c.height = 9;
      const g = c.getContext("2d");
      if (!g) return false;
      g.drawImage(v, 0, 0, 16, 9);
      const d = g.getImageData(15, 8, 1, 1).data;
      return d[0] > 235 && d[1] > 235 && d[2] > 235; // the corner cell is white only while the marker shows
    },
    null,
    { timeout: 30_000, polling: 50 },
  );
}

/** Waits until the recording is over and the capture screen is gone. @param {Page} page @param {number} timeout */
export async function waitForCaptureEnd(page, timeout) {
  await expect(page.locator("#btnRecToggle")).toHaveCount(0, { timeout });
}

/**
 * One recording of the synthetic 30 m clip, from the test page until the capture screen is gone (it ends by itself
 * after the finish line).
 * @param {Page} page @param {{beforeStart?: () => Promise<unknown>}} [o]  beforeStart: runs just before the round
 * button is pressed
 */
export async function recordSprint(page, o = {}) {
  await openCamera(page);
  await expectCameraGoodEnough(page);
  await confirmAndOpenFullScreen(page);
  await waitForClipStart(page);
  if (o.beforeStart) await o.beforeStart();
  await page.locator("#jrGo").click();
  await waitForCaptureEnd(page, 60_000);
}
