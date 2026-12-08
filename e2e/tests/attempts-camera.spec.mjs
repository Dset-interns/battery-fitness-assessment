// A retake, then the replacement recorded through Chrome's fake camera and the real capture handler (ruling C23: a separate video for each attempt;
// KHOJ Test 7: two 30 m trials). The camera plays the synthetic clip of tools/fixtures/fake_camera.mjs (a block, no person).
import { test, expect } from "../helpers/fixtures.mjs";
import { ensureFakeCameras, SPRINT } from "../../tools/fixtures/fake_camera.mjs";
import { readState } from "../helpers/app.mjs";
import { seedState, loadState } from "../helpers/seed.mjs";
import { installTestKeystore } from "../helpers/keystore.mjs";

const { sprint } = ensureFakeCameras();
test.use({
  permissions: ["camera"],
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${sprint}`, "--autoplay-policy=no-user-gesture-required"] },
});
test.setTimeout(150_000);

/** @param {number} v */
const run = v => ({ valid: true, value: v, unit: "s", confidence: "GREEN", reasons: [], method: { code: "METHOD_MANUAL_ENTRY" }, audit: [] });

test("a retaken 30 m attempt is replaced by a new recording that names it; the earlier attempt is kept and does not count", async ({ page, watch }) => {
  await installTestKeystore(page);
  const hist = [run(6.2), run(5.1)];
  const state = { ...seedState({ lang: "en", testKey: "sprint_30m", results: { "1:sprint_30m": { ...hist[1], attemptsHistory: hist } } }), trackLines: { sprint_30m: { startX: SPRINT.startX, finishX: SPRINT.finishX } } };
  await loadState(page, state);
  await expect(page.locator("#btnOpenCamera")).toBeDisabled();                                // two of two used
  await page.locator('[data-act="retake"][data-n="2"]').click();
  await page.locator('[data-act="retakeReason"][data-c="RETAKE_SIGNAL"]').click();
  await page.locator('[data-act="retakeConfirm"]').click();
  await page.locator("#btnOpenCamera").click();

  await expect(page.locator("#btnRecToggle")).toBeVisible();
  await expect(page.locator("#vidQuality")).toContainText(/1280×720/, { timeout: 15_000 });
  await page.evaluate(() => { for (const id of ["declAth", "declCoach"]) { const c = /** @type {HTMLInputElement} */ (document.getElementById(id)); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); } });
  await expect(page.locator("#btnRecToggle")).toBeEnabled();
  await page.waitForFunction(() => {
    const v = /** @type {HTMLVideoElement} */ (document.getElementById("camVideo")); if (!v || !v.videoWidth) return false;
    const c = document.createElement("canvas"); c.width = 16; c.height = 9; const g = c.getContext("2d"); if (!g) return false; g.drawImage(v, 0, 0, 16, 9);
    const d = g.getImageData(15, 8, 1, 1).data; return d[0] > 235 && d[1] > 235 && d[2] > 235;
  }, null, { timeout: 30_000, polling: 50 });
  await page.locator("#btnRecToggle").click();
  await expect(page.locator("#btnRecToggle")).toHaveCount(0, { timeout: 60_000 });
  await expect(page.locator('[role="dialog"][aria-label="Saved"]')).toBeVisible();

  const c = (await readState(page)).results["1:sprint_30m"], h = c.attemptsHistory;
  expect(h).toHaveLength(3);                                                                  // the set-aside attempt and its value are still there
  expect(h[1].retake.code).toBe("RETAKE_SIGNAL");
  expect(h[2].replaces).toBe(2);
  expect(h[2].audit.some((/** @type {any} */ x) => x.code === "AUDIT_REPLACES" && x.params.replaces === 2 && x.params.why === "RETAKE_SIGNAL")).toBe(true);
  expect(h[2].video.key).toMatch(/^v:1:sprint_30m:3:/);                                       // its own video, numbered as the third recording
  expect(c.valid).toBe(true);
  // the score is the best of the two that count (attempts 1 and 3), never the set-aside 5.1 s
  expect(c.value).toBe(Math.min(6.2, h[2].value ?? Infinity));
  await expect(page.locator("#btnRetakeLast")).toBeVisible();                                 // the saved sheet offers a retake of the attempt just made
  expect(watch.errors).toEqual([]);
});
