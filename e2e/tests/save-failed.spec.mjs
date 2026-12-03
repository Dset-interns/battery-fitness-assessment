// A 30 m recording whose result cannot be saved (the phone's storage refuses the state): through Chrome's fake camera, the real capture handler.
// Proves what the user sees and what survives (KI-009, round 3 to 6 of structured-results):
//   - the attempt is NOT counted: the app goes to the cell screen (not the saved sheet) and says "could not be saved";
//   - nothing in the stored state holds the result; the recording journal and the video are still in IndexedDB;
//   - after the storage works again and the app restarts, the unfinished recording is recovered (journal closed) and the attempt is still not counted.
// The storage failure is made by the test: an init script makes Storage.prototype.setItem throw QuotaExceededError for the state key while
// window.__failSave is true. The camera plays the synthetic clip of tools/fixtures/fake_camera.mjs (a block, no person). Nothing in ios/ is changed.
import { test, expect } from "../helpers/fixtures.mjs";
import { ensureFakeCameras, SPRINT } from "../../tools/fixtures/fake_camera.mjs";
import { STATE_KEY } from "../helpers/app.mjs";
import { installTestKeystore } from "../helpers/keystore.mjs";

const { sprint } = ensureFakeCameras();
test.use({
  permissions: ["camera"],
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${sprint}`, "--autoplay-policy=no-user-gesture-required"] },
});
test.setTimeout(150_000);

const seed = () => ({
  lang: "en", route: "cell", sequencing: "ATHLETE_WISE", cameraDistanceM: 2.5, lastRefCm: 29.7, boxZeroCm: 23, calib: {}, assessor: "Test Assessor",
  trackLines: { sprint_30m: { startX: SPRINT.startX, finishX: SPRINT.finishX } },
  athletes: [{ id: 1, name: "Sample Athlete", age: 16, gender: "M", consent: { v: 2, at: Date.now(), signer: "Sample Athlete", rel: "self", minor: false, items: { assess: true, video: true, data: true, parent_height: false, location: false } } }],
  selectedAthleteId: 1, selectedTestKey: "sprint_30m", results: {}, session: { mode: "COACH", athleteIds: [1], startedAt: Date.now(), date: new Date().toISOString().slice(0, 10) },
});

/** Every key (and the size of the blob, when there is one) of the app's media store. @param {import("@playwright/test").Page} page */
const mediaKeys = page => page.evaluate(() => new Promise(resolve => {
  const r = indexedDB.open("bfa_media", 1);
  r.onsuccess = () => { const st = r.result.transaction("media", "readonly").objectStore("media"), ks = st.getAllKeys(), vs = st.getAll(); vs.onsuccess = () => resolve(/** @type {IDBValidKey[]} */ (ks.result).map((k, i) => ({ key: String(k), size: vs.result[i] && vs.result[i].blob ? vs.result[i].blob.size : null }))); };
}));

/**
 * Opens the app on the cell screen, records the fake 30 m clip and waits for the capture to end. `fail`: the storage refuses the state from just before the recording starts.
 * @param {import("@playwright/test").Page} page @param {boolean} fail
 */
async function recordTheRun(page, fail) {
  await page.addInitScript(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (/** @type {any} */ (window).__failSave && String(k).startsWith("sai_ios_state_v5")) throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      return real.call(this, k, v);
    };
  });
  await installTestKeystore(page);
  await page.goto("/index.html");
  await page.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), /** @type {const} */ ([STATE_KEY, seed()]));
  await page.reload();
  await page.getByRole("button", { name: /start capture|कैप्चर/i }).first().click();
  await expect(page.locator("#btnRecToggle")).toBeVisible();
  await expect(page.locator("#vidQuality")).toContainText(/1280×720/, { timeout: 15_000 });
  await page.evaluate(() => { for (const id of ["declAth", "declCoach"]) { const c = /** @type {HTMLInputElement} */ (document.getElementById(id)); c.checked = true; c.dispatchEvent(new Event("change")); } });
  await expect(page.locator("#btnRecToggle")).toBeEnabled();
  await page.waitForFunction(() => {
    const v = /** @type {HTMLVideoElement} */ (document.getElementById("camVideo")); if (!v || !v.videoWidth) return false;
    const c = document.createElement("canvas"); c.width = 16; c.height = 9; const g = c.getContext("2d"); if (!g) return false; g.drawImage(v, 0, 0, 16, 9);
    const d = g.getImageData(15, 8, 1, 1).data; return d[0] > 235 && d[1] > 235 && d[2] > 235;
  }, null, { timeout: 30_000, polling: 50 });
  // from here on the phone refuses to save the state (when `fail`)
  if (fail) await page.evaluate(() => { /** @type {any} */ (window).__failSave = true; });
  await page.locator("#btnRecToggle").click();
  await expect(page.locator("#btnRecToggle")).toHaveCount(0, { timeout: 60_000 });
}

test("the same run with a working storage is counted and shows the saved sheet, with no failure message (the other side of the decision)", async ({ page, watch }) => {
  await recordTheRun(page, false);
  await expect(page.locator('[role="dialog"][aria-label="Saved"]')).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/could not be saved on this phone/);
  const state = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY);
  expect(Object.keys(state.results)).toEqual(["1:sprint_30m"]);
  expect(state.results["1:sprint_30m"].valid).toBe(true);
  expect((/** @type {Array<{key: string}>} */ (await mediaKeys(page))).filter(m => m.key.startsWith("j:")), "the journal is closed").toEqual([]);
  expect(watch.errors).toEqual([]);
});

test("a 30 m result that cannot be saved: cell screen and message, nothing counted, journal and video kept; recovered after a restart, still not counted", async ({ page, watch }) => {
  await recordTheRun(page, true);

  // what the user sees: the message, the cell screen, not the saved sheet
  await expect(page.locator(".toast")).toContainText(/could not be saved on this phone/);
  await expect(page.locator(".saved-wrap")).toHaveCount(0);
  await expect(page.locator('[role="dialog"][aria-label="Saved"]')).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(/ATTEMPT REJECTED/i);
  // what is stored: no result (the last state the storage accepted is the seed), the journal and the video are still there
  const state = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY);
  expect(Object.keys(state.results), "no result is stored").toEqual([]);
  const media = /** @type {Array<{key: string, size: number|null}>} */ (await mediaKeys(page));
  const journals = media.filter(m => m.key.startsWith("j:")), videos = media.filter(m => m.key.startsWith("v:") && (m.size ?? 0) > 10_000);
  expect(journals, "the recording journal is kept").toHaveLength(1);
  expect(videos, "the video is kept").toHaveLength(1);

  // the storage works again and the app restarts: the unfinished recording is recovered and the attempt is still not counted
  await page.evaluate(() => { /** @type {any} */ (window).__failSave = false; });
  await page.reload();
  await expect(page.locator(".toast")).toContainText(/unfinished recording/);
  await expect.poll(async () => (/** @type {Array<{key: string}>} */ (await mediaKeys(page))).filter(m => m.key.startsWith("j:")).length, { timeout: 15_000 }).toBe(0);
  const after = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY);
  expect(after.recoveredRecordings.map((/** @type {{key: string}} */ r) => r.key)).toEqual([videos[0].key]);
  expect(Object.keys(after.results), "recovered, not counted, not counted twice").toEqual([]);
  expect((/** @type {Array<{key: string, size: number|null}>} */ (await mediaKeys(page))).some(m => m.key === videos[0].key), "the video is still there").toBe(true);
  expect(watch.errors).toEqual([]);
});
