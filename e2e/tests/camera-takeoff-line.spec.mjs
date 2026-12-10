// The Standing Broad Jump take-off line (KHOJ Test 5) on the capture screen: the assessor taps the line, it is saved with the picture it was tapped
// on, the status says so, and Reset removes it. Chrome's fake camera and a scripted skeleton; nothing here is a person. (The scoring of the line is
// tested on synthetic frames in tests/broad_jump_page.test.js and tests/measure/broadJump.test.js.)
import { test, expect } from "../helpers/fixtures.mjs";
import { ensureFakeCameras } from "../../tools/fixtures/fake_camera.mjs";
import { STATE_KEY } from "../helpers/app.mjs";
import { seedState, heightResult, loadState } from "../helpers/seed.mjs";
import { installFakePose, jumpScenario } from "../helpers/fakePose.mjs";

const { idle } = ensureFakeCameras();
test.use({
  permissions: ["camera"],
  serviceWorkers: "block",
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${idle}`, "--autoplay-policy=no-user-gesture-required"] },
});
test.setTimeout(90_000);

for (const lang of /** @type {const} */ (["en", "hi"])) {
  test(`broad jump: tap the take-off line, it is saved and shown, and Reset removes it (${lang})`, async ({ page }) => {
    await installFakePose(page, jumpScenario({ statureCm: 170, pxPerCm: 2.4, sideOn: true, armAt: 3.0, armDur: 0.8, dipAt: 8.0, dipDur: 0.5, dipDepthCm: 14, upDur: 0.25, riseCm: 38, absorbDepthCm: 8, absorbDur: 0.5, jitterPx: 0 }));
    await loadState(page, seedState({ lang, testKey: "broad_jump", results: heightResult(170), calib: {} }));
    await page.getByRole("button", { name: /start capture|कैप्चर/i }).first().click();
    await expect(page.locator("#btnRecToggle")).toBeVisible();
    await page.waitForFunction(() => /** @type {any} */ (window).__e2e.calls > 5, null, { timeout: 30_000 });
    const status = page.locator("#sprintStatus");
    const stored = () => page.evaluate(k => (JSON.parse(localStorage.getItem(k) || "null").trackLines || {}).broad_jump, STATE_KEY);
    // before: no line, and the screen says that the result will be amber (English and Hindi)
    await expect(status).toContainText(lang === "en" ? /Take-off line not set/ : /टेक-ऑफ़ रेखा तय नहीं है/);
    expect(await stored()).toBeUndefined();
    // arm the tap and tap the picture
    await page.locator("#btnSetStart").click();
    await expect(status).toContainText(lang === "en" ? /Tap the TAKE-OFF line/ : /टेक-ऑफ़ रेखा पर टैप करें/);
    await page.locator("#camCanvas").scrollIntoViewIfNeeded();      // the set-up card above the picture is taller since the camera-square sentence was added (9 Dec): scroll before clicking by page coordinates
    const box = await page.locator("#camCanvas").boundingBox();
    if (!box) throw new Error("the camera canvas has no box");
    await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.5);
    await expect(status).not.toContainText(lang === "en" ? /not set|Tap the TAKE-OFF/ : /तय नहीं है|टैप करें/);
    const line = await stored();
    expect(line && typeof line.startX === "number" && line.startX > 0.3 && line.startX < 0.5, JSON.stringify(line)).toBe(true);
    // the picture the line was tapped on is kept with it (so a moved phone is seen)
    expect(await page.evaluate(() => localStorage.getItem("sai_trackref_broad_jump"))).not.toBeNull();
    // reset removes the line and the picture
    await page.locator("#btnSprintReset").click();
    await expect(status).toContainText(lang === "en" ? /Take-off line not set/ : /टेक-ऑफ़ रेखा तय नहीं है/);
    expect(await stored()).toBeUndefined();
    expect(await page.evaluate(() => localStorage.getItem("sai_trackref_broad_jump"))).toBeNull();
  });
}
