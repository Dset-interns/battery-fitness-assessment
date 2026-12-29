// The Standing Broad Jump take-off line (KHOJ Test 5) on the capture screen: the assessor drags the line onto the
// tape, it is saved with the picture it was
// set on, the status says so, and Reset removes it. Chrome's fake camera and a scripted skeleton; nothing here is a
// person. (The scoring of the line is
// tested on synthetic frames in tests/broad-jump/broad_jump_page.test.js and tests/broad-jump/broadJump.test.js.)
import { test, expect } from "../helpers/fixtures.mjs";
import { ensureFakeCameras } from "../../tools/fixtures/fake_camera.mjs";
import { STATE_KEY } from "../helpers/app.mjs";
import { seedState, heightResult, loadState } from "../helpers/seed.mjs";
import { installFakePose, jumpScenario } from "../helpers/fakePose.mjs";
import { openCamera } from "../helpers/capture.mjs";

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
  test(`broad jump: drag the take-off line, it is saved and shown, and Reset removes it (${lang})`, async ({
    page,
  }) => {
    await installFakePose(
      page,
      jumpScenario({
        statureCm: 170,
        pxPerCm: 2.4,
        sideOn: true,
        armAt: 3.0,
        armDur: 0.8,
        dipAt: 8.0,
        dipDur: 0.5,
        dipDepthCm: 14,
        upDur: 0.25,
        riseCm: 38,
        absorbDepthCm: 8,
        absorbDur: 0.5,
        jitterPx: 0,
      }),
    );
    await loadState(page, seedState({ lang, testKey: "broad_jump", results: heightResult(170), calib: {} }));
    await openCamera(page);
    await page.waitForFunction(() => /** @type {any} */ (window).__e2e.calls > 5, null, { timeout: 30_000 });
    const status = page.locator("#hsNote");
    const stored = () =>
      page.evaluate(k => (JSON.parse(localStorage.getItem(k) || "null").trackLines || {}).broad_jump, STATE_KEY);
    // before: no line, and the screen says that the result will be amber (English and Hindi)
    await expect(status).toContainText(lang === "en" ? /Take-off line not set/ : /टेक-ऑफ़ रेखा तय नहीं है/);
    expect(await stored()).toBeUndefined();
    // drag the line in the picture, by its handle, to 40 % of the width (the handle's label asks for it until the
    // line is set)
    const handle = page.locator("#glT"),
      label = page.locator("#glTLbl");
    await expect(label).toHaveText(lang === "en" ? /drag onto the tape/ : /टेप पर खींचें/);
    await page.locator("#bjLines").click();
    await expect(page.locator("#hsSheet")).toBeHidden(); // the sheet goes away while the lines are dragged
    const box = await page.locator("#camCanvas").boundingBox(),
      h = await handle.boundingBox();
    if (!box || !h) throw new Error("the camera canvas or the line's handle has no box");
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.4, h.y + h.height / 2, { steps: 8 });
    await page.mouse.up();
    await page.locator("#hsBack").click();
    await expect(page.locator("#hsSheet")).toBeVisible();
    await page.waitForTimeout(2500); // the page looks once a second whether the phone moved; it stands still, so the line must stay set
    await expect(page.locator("#hsPill")).toContainText(lang === "en" ? /Take-off line set/ : /टेक-ऑफ़ रेखा तय है/);
    await expect(status).not.toContainText(lang === "en" ? /not set/ : /तय नहीं/);
    await expect(label).not.toHaveText(lang === "en" ? /drag/ : /खींचें/);
    const line = await stored();
    expect(
      line && typeof line.startX === "number" && line.startX > 0.3 && line.startX < 0.5,
      JSON.stringify(line),
    ).toBe(true);
    // the picture the line was set on is kept with it (so a moved phone is seen)
    expect(await page.evaluate(() => localStorage.getItem("sai_trackref_broad_jump"))).not.toBeNull();
    // reset removes the line and the picture
    await page.locator("#btnSprintReset").click();
    await expect(status).toContainText(lang === "en" ? /Take-off line not set/ : /टेक-ऑफ़ रेखा तय नहीं है/);
    expect(await stored()).toBeUndefined();
    expect(await page.evaluate(() => localStorage.getItem("sai_trackref_broad_jump"))).toBeNull();
  });
}
