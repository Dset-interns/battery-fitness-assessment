// The video-quality rule on a real (fake) camera: Chrome's built-in fake camera delivers a small picture at a low frame rate, which is below the
// requirement (1280x720, at least 27 fps), so the recording must be BLOCKED with a message, in both languages. The 1280x720 / 30 fps clip of
// tools/fixtures/fake_camera.mjs is allowed (see camera-sprint.spec.mjs).
import { test, expect } from "../helpers/fixtures.mjs";
import { loadState, seedState, heightResult } from "../helpers/seed.mjs";
import { tickDeclaration } from "../helpers/capture.mjs";

test.use({ permissions: ["camera"], launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] } });

for (const lang of /** @type {const} */ (["en", "hi"])) {
  test(`a camera below 1280x720 or under 27 fps cannot record (${lang})`, async ({ page }) => {
    const words = lang === "en" ? /smaller than 1280×720|27 fps or more is needed/ : /1280×720 से छोटी|27 fps या अधिक चाहिए/;
    // Height and Vertical Jump: their own set-up screen. On the jump's one, Done waits for nothing but the declaration, the storage and the camera, so there it is the camera that keeps it off.
    for (const testKey of ["height", "vertical_jump"]) {
      await loadState(page, seedState({ lang, testKey, results: testKey === "height" ? {} : heightResult(170) }));
      await page.locator("#btnOpenCamera").click();
      await expect(page.locator("#hsNote")).toContainText(words, { timeout: 15_000 });
      await tickDeclaration(page);
      await expect(page.locator("#hsDone"), testKey).toBeDisabled();
      await expect(page.locator("#btnRecToggle"), testKey).toBeDisabled();
    }
    // The other camera tests: Start capture does not open the full-screen camera, so there is no button to record with.
    await loadState(page, seedState({ lang, testKey: "sit_ups" }));
    await page.locator("#btnOpenCamera").click();
    await expect(page.locator("#vidQuality")).toContainText(words, { timeout: 15_000 });
    await tickDeclaration(page);
    await page.locator("#btnStartCapture").click();
    await expect(page.locator("#jrGo")).toBeHidden();
    await expect(page.locator("#btnRecToggle")).toBeDisabled();
  });
}
