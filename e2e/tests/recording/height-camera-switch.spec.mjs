// The Height set-up screen covers the page's old camera button, so it has its own (24 Dec 2026). The camera is a
// made-up grey picture: no person, no real camera.
import { test, expect } from "../../helpers/fixtures.mjs";
import { installFakePose } from "../../helpers/fakePose.mjs";
import { seedState, loadState } from "../../helpers/seed.mjs";

test.use({ serviceWorkers: "block" }); // the made-up pose runtime must answer, not the service worker

test("Switch camera on the Height set-up asks for the front camera, then the back one again", async ({ page }) => {
  await installFakePose(page, /** @type {any} */ ({ frames: [] }));
  await page.addInitScript(() => {
    const w = /** @type {any} */ (window);
    w.__asked = [];
    navigator.mediaDevices.getUserMedia = async (/** @type {any} */ c) => {
      w.__asked.push(c.video.facingMode);
      const cv = document.createElement("canvas");
      cv.width = 720;
      cv.height = 1280;
      const x = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
      setInterval(() => {
        x.fillStyle = "#777";
        x.fillRect(0, 0, 720, 1280);
      }, 33);
      return cv.captureStream(30);
    };
  });
  await loadState(page, seedState({ lang: "en", testKey: "height", results: {} }));
  await page
    .getByRole("button", { name: /^Start/ })
    .first()
    .click();
  const flip = page.locator("#hsFlip");
  await expect(flip).toBeVisible();
  const last = () => page.evaluate(() => /** @type {any} */ (window).__asked.at(-1));
  await expect.poll(last).toBe("environment");
  await flip.click();
  await expect.poll(last).toBe("user");
  await flip.click();
  await expect.poll(last).toBe("environment");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
});
