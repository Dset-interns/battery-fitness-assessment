// The video-quality rule on a real (fake) camera: Chrome's built-in fake camera delivers a small picture at a low frame rate, which is below the
// requirement (1280x720, at least 27 fps), so the recording must be BLOCKED with a message, in both languages. The 1280x720 / 30 fps clip of
// tools/fixtures/fake_camera.mjs is allowed (see camera-sprint.spec.mjs).
import { test, expect } from "../helpers/fixtures.mjs";
import { STATE_KEY } from "../helpers/app.mjs";

test.use({ permissions: ["camera"], launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] } });

for (const lang of /** @type {const} */ (["en", "hi"])) {
  test(`a camera below 1280x720 or under 27 fps cannot record (${lang})`, async ({ page }) => {
    await page.goto("/index.html");
    await page.evaluate(([k, l]) => localStorage.setItem(k, JSON.stringify({
      lang: l, route: "cell", sequencing: "ATHLETE_WISE", cameraDistanceM: 2.5, calib: {}, assessor: "Test Assessor",
      athletes: [{ id: 1, name: "Sample Athlete", age: 16, gender: "M", consent: { v: 2, at: Date.now(), signer: "Sample Athlete", rel: "self", minor: false, items: { assess: true, video: true, data: true, parent_height: false, location: false } } }],
      selectedAthleteId: 1, selectedTestKey: "height", results: {}, session: { mode: "COACH", athleteIds: [1], startedAt: Date.now(), date: new Date().toISOString().slice(0, 10) },
    })), /** @type {const} */ ([STATE_KEY, lang]));
    await page.reload();
    await page.getByRole("button", { name: /start capture|कैप्चर/i }).first().click();
    await expect(page.locator("#btnRecToggle")).toBeVisible();
    await expect(page.locator("#vidQuality")).toContainText(lang === "en" ? /This phone cannot record this test/ : /यह फ़ोन यह टेस्ट रिकॉर्ड नहीं कर सकता/, { timeout: 15_000 });
    await page.evaluate(() => { for (const id of ["declAth", "declCoach"]) { const c = /** @type {HTMLInputElement} */ (document.getElementById(id)); c.checked = true; c.dispatchEvent(new Event("change")); } });
    await expect(page.locator("#btnRecToggle")).toBeDisabled();
    await expect(page.locator("#declHint")).toContainText(lang === "en" ? /cannot be recorded on it/ : /रिकॉर्ड नहीं हो सकता/);
  });
}
