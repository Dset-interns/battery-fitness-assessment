// "Phone moved" on a phone that stands still (field test 24 Dec 2026): the camera was compared with a picture kept
// from an earlier place, because a sheet the app finds itself
// saved no new one. A drawn wall with marks on it and a drawn sheet; no person.
import { test, expect } from "../../helpers/fixtures.mjs";
import { installFakePose } from "../../helpers/fakePose.mjs";
import { seedState, loadState } from "../../helpers/seed.mjs";

test.use({ serviceWorkers: "block" });

/**
 * Opens the Height camera on the drawn wall, every text of the status pill kept in window.__pills.
 * @param {import("@playwright/test").Page} page
 * @param {boolean} stale  a picture from another place is already stored
 */
async function openCamera(page, stale) {
  await installFakePose(page, /** @type {any} */ ({ frames: [] }));
  await page.addInitScript(() => {
    const W = 720,
      H = 1280,
      w = /** @type {any} */ (window);
    w.__at = { x: 0, y: 0, figure: false };
    w.__draw = (
      /** @type {CanvasRenderingContext2D} */ x,
      /** @type {{x: number, y: number, figure: boolean}} */ at,
    ) => {
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.fillStyle = "#8a8f96";
      x.fillRect(0, 0, W, H);
      x.translate(at.x, at.y);
      for (let i = 0; i < 60; i++) {
        x.fillStyle = i % 2 ? "#6b7078" : "#a4a9b0";
        x.fillRect(((i * 197) % 700) - 20, ((i * 331) % 1250) - 20, 18 + ((i * 7) % 40), 10 + ((i * 11) % 50));
      }
      x.fillStyle = "#8a8f96";
      x.fillRect(90, 530, 166, 210);
      x.fillStyle = "#fff";
      x.fillRect(120, 560, 106, 150);
      if (at.figure) {
        x.fillStyle = "#23272e";
        x.fillRect(400, 250, 200, 800);
      }
    };
    navigator.mediaDevices.getUserMedia = async () => {
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      const x = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
      w.__draw(x, w.__at);
      setInterval(() => w.__draw(x, w.__at), 33);
      return cv.captureStream(30);
    };
    w.__e2ePose = () => ({ landmarks: [], segmentationMasks: [] });
    setInterval(
      () => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: 90, gamma: 0 })),
      100,
    );
    w.__pills = [];
    setInterval(() => {
      const p = document.getElementById("hsPill"),
        s = p ? p.textContent || "" : "";
      if (s && s !== w.__pills[w.__pills.length - 1]) w.__pills.push(s);
    }, 40);
  });
  await loadState(page, seedState({ lang: "en", testKey: "height", results: {} }));
  if (stale)
    await page.evaluate(async () => {
      // as saved when a sheet was marked by hand somewhere else
      const { sprGray } = await import(/** @type {any} */ ("/src/vision/frameMotion.js")),
        cv = document.createElement("canvas");
      cv.width = 720;
      cv.height = 1280;
      /** @type {any} */ (window).__draw(cv.getContext("2d"), { x: 60, y: 90, figure: false });
      Object.assign(cv, { videoWidth: 720, videoHeight: 1280 });
      const f = sprGray(/** @type {any} */ (cv));
      let s = "";
      for (const b of f.g) s += String.fromCharCode(b);
      localStorage.setItem("sai_trackref_cal_height", JSON.stringify({ w: f.w, h: f.h, d: btoa(s) }));
    });
  await page
    .getByRole("button", { name: /^Start/ })
    .first()
    .click();
  await expect(page.locator("#hsPill")).toContainText("A4 sheet found", { timeout: 20000 });
}
const pills = (/** @type {import("@playwright/test").Page} */ page) =>
  page.evaluate(() => /** @type {any} */ (window).__pills.join(" > "));

test("a phone on a stand is not said to have moved, with a picture from another place stored", async ({ page }) => {
  await openCamera(page, true);
  await page.waitForTimeout(5000);
  expect(await pills(page)).not.toContain("moved");
  await expect(page.locator("#hsPill")).toContainText("A4 sheet found");
});
test("somebody walking into the picture does not make the phone moved", async ({ page }) => {
  await openCamera(page, false);
  await page.evaluate(() => {
    /** @type {any} */ (window).__at.figure = true;
  });
  await page.waitForTimeout(4000);
  expect(await pills(page)).not.toContain("moved");
  await expect(page.locator("#hsPill")).toContainText("A4 sheet found");
});
test("a phone that really moves: the sheet is found again at its new place", async ({ page }) => {
  await openCamera(page, false);
  await page.evaluate(() => {
    Object.assign(/** @type {any} */ (window).__at, { x: 90, y: 60 });
  });
  const mid = () =>
    page.evaluate(() => {
      const c = JSON.parse(localStorage.getItem("sai_ios_state_v5") || "{}").calib.height;
      return (c.ends[0].x + c.ends[1].x) / 2;
    });
  await expect.poll(mid, { timeout: 15000 }).toBeGreaterThan(173 + 80);
  await expect(page.locator("#hsPill")).toContainText("A4 sheet found", { timeout: 5000 });
});
