// The 800 m run's camera set-up screen: the line is tapped in the picture, the lap length is chosen, both are saved,
// and Reset takes both back, also on the
// screen. Chrome's fake camera; nothing here is a person. (The timing itself is tested on synthetic frames in
// tests/pages/result_reasons_page.test.js.)
import { test, expect } from "../helpers/fixtures.mjs";
import { ensureFakeCameras } from "../../tools/fixtures/fake_camera.mjs";
import { STATE_KEY } from "../helpers/app.mjs";
import { seedState, loadState } from "../helpers/seed.mjs";
import { openCamera, confirmAndOpenFullScreen } from "../helpers/capture.mjs";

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
test.setTimeout(90_000);

for (const lang of /** @type {const} */ (["en", "hi"])) {
  test(`800 m run: the line and the lap length are set, saved, and taken back by Reset (${lang})`, async ({ page }) => {
    await loadState(page, seedState({ lang, testKey: "endurance_run", results: {} }));
    await openCamera(page);
    const stored = () =>
      page.evaluate(k => (JSON.parse(localStorage.getItem(k) || "null").trackLines || {}).endurance_run, STATE_KEY);
    const lap = (/** @type {number} */ m) => page.locator(`[data-lap="${m}"]`),
      row = page.locator("#btnSetStart"),
      done = page.locator("#hsDone");
    await expect(lap(400)).toHaveAttribute("aria-pressed", "true");
    await expect(done).toBeDisabled();
    // the row, then the line in the picture
    await row.click();
    await expect(page.locator(".cam-wrap")).toHaveClass(/tapping/);
    const box = await page.locator("#camCanvas").boundingBox();
    if (!box) throw new Error("the camera canvas has no box");
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await expect(row).toContainText(lang === "en" ? /Set\. Tap here to set it again/ : /तय है/);
    expect(await stored()).toMatchObject({ lapM: 400 });
    expect(Math.abs((await stored()).lineX - 0.5)).toBeLessThan(0.05);
    // the laps
    await lap(200).click();
    await expect(lap(200)).toHaveAttribute("aria-pressed", "true");
    await expect(lap(400)).toHaveAttribute("aria-pressed", "false");
    expect(await stored()).toMatchObject({ lapM: 200 });
    // Reset: nothing stored, so the run would be timed with 400 m laps, and the screen says the same
    await page.locator("#btnSprintReset").click();
    expect(await stored()).toBeUndefined();
    await expect(row).toContainText(lang === "en" ? /Tap here, then tap the line/ : /फिर तस्वीर में रेखा पर टैप करें/);
    await expect(lap(400)).toHaveAttribute("aria-pressed", "true");
    await expect(lap(200)).toHaveAttribute("aria-pressed", "false");
    // set again: with the declaration the recording screen opens
    await row.click();
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await confirmAndOpenFullScreen(page);
  });
}
