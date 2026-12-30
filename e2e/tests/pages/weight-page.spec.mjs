// Weight on its one page: type the number, a photo of a drawn display, save, and the reading is shown when the page
// is opened again. No person in anything.
import { test, expect } from "../../helpers/fixtures.mjs";
import { seedState, loadState } from "../../helpers/seed.mjs";
import { readState } from "../../helpers/app.mjs";

const open = async (/** @type {import("@playwright/test").Page} */ page, lang = "en") => {
  await loadState(page, seedState({ lang: /** @type {any} */ (lang), testKey: "weight", results: {} }));
  await page.evaluate(() => /** @type {HTMLElement|null} */ (document.querySelector('[data-act="back"]'))?.click());
  await page.locator('[data-act="open"][data-t="weight"]').first().click();
  await expect(page.locator(".hpm-d")).toBeVisible();
};
/** A drawn scale display as a PNG. @param {import("@playwright/test").Page} page */
const display = async page =>
  Buffer.from(
    await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 1200;
      c.height = 900;
      const x = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
      x.fillStyle = "#cfd8c8";
      x.fillRect(0, 0, 1200, 900);
      x.fillStyle = "#111";
      x.font = "400px sans-serif";
      x.fillText("45.6", 180, 580);
      return c.toDataURL("image/png").split(",")[1];
    }),
    "base64",
  );

test("the weight is typed, rounded, saved with its photo, and shown the next time", async ({ page }) => {
  await open(page);
  await page.locator('[data-act="savemanual"]').click();
  await expect(page.getByText("Type the weight shown on the scale first")).toBeVisible(); // nothing typed: nothing saved
  await page.locator('[data-f2="val"]').fill("45.6");
  await page.locator("#inp-photo").setInputFiles({ name: "d.png", mimeType: "image/png", buffer: await display(page) });
  await expect(page.locator(".wt-img")).toBeVisible();
  await expect(page.locator('[data-f2="val"]')).toHaveValue("45.6"); // the photo does not lose what was typed
  await page.locator('[data-act="savemanual"]').click();
  await expect(page.locator(".hpm-d")).toHaveCount(0);
  const r = (await readState(page)).results["1:weight"];
  expect(r).toMatchObject({ valid: true, value: 46, unit: "kg", confidence: "GREEN" });
  expect(r.photo.key).toBe("p:1:weight:1");
  await page.locator('[data-act="open"][data-t="weight"]').first().click();
  await expect(page.locator("#attemptsList")).toContainText("46 kg");
});
test("Back leaves without saving, and with the keyboard open the field and Save are both on the screen (Hindi)", async ({
  page,
}) => {
  await open(page, "hi");
  await page.setViewportSize({ width: 412, height: 520 });
  for (const sel of ['[data-f2="val"]', '[data-act="savemanual"]']) {
    const b = await page.locator(sel).boundingBox();
    expect(b && b.y >= 0 && b.y + b.height <= 520).toBe(true);
  }
  const f = await page.locator('[data-f2="val"]').boundingBox(),
    bar = await page.locator(".hp2-bar").boundingBox();
  expect(f && bar && f.y + f.height <= bar.y).toBe(true);
  await page.locator('.hp2-topl [data-act="back"]').click();
  await expect(page.locator(".hpm-d")).toHaveCount(0);
  expect((await readState(page)).results["1:weight"]).toBeUndefined();
});
