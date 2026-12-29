// Height from start to end on a made-up picture: a grey wall, a drawn A4 sheet and a drawn figure (no person). The
// height must be the lines' distance on the sheet's scale less the wall distance, the ground line where the drawn
// wall meets the drawn floor (not at the heel points), and the
// picture with the lines must open from the result.
import { test, expect } from "../helpers/fixtures.mjs";
import { installFakePose } from "../helpers/fakePose.mjs";
import { seedState, loadState } from "../helpers/seed.mjs";

test.use({ serviceWorkers: "block" });
test("Height: sheet, ground line to head line, and the picture with the lines", async ({ page }) => {
  test.setTimeout(90000);
  await installFakePose(page, /** @type {any} */ ({ frames: [] }));
  await page.addInitScript(() => {
    const W = 720,
      H = 1280,
      TOP = 250,
      HEEL = 1026,
      X = 470,
      w = /** @type {any} */ (window),
      g = (/** @type {number} */ y) => TOP + ((y - 370) * (HEEL - TOP)) / (953.5 - 370);
    const draw = (/** @type {CanvasRenderingContext2D} */ x) => {
      x.fillStyle = "#8a8f96";
      x.fillRect(0, 0, W, H);
      x.fillStyle = "#fff";
      x.fillRect(120, 560, 106, 150);
      x.fillStyle = "#333a44";
      x.fillRect(X - 28, TOP, 56, 100);
      x.fillRect(X - 70, 350, 140, 330);
      x.fillRect(X - 50, 680, 100, HEEL - 680);
      x.fillStyle = "#5f646b";
      x.fillRect(0, 1034, W, H - 1034);
      x.fillRect(0, 120, W, 12);
    }; // the grey rail high on the wall shows, with the floor line, that the camera looks straight at the wall
    navigator.mediaDevices.getUserMedia = async () => {
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      const x = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
      draw(x);
      setInterval(() => draw(x), 33);
      return cv.captureStream(30);
    };
    const m = new Uint8Array(W * H);
    for (let r = TOP; r < HEEL + 30; r++) m.fill(255, r * W + X - 28, r * W + X + 28);
    const row = /** @type {Record<number, number[]>} */ ({
      0: [460, 0],
      1: [450, 8],
      2: [450, 10],
      3: [452, 14],
      4: [452, -8],
      5: [452, -10],
      6: [452, -14],
      7: [455, 26],
      8: [455, -26],
      11: [527, 55],
      12: [527, -55],
      23: [697, 33],
      24: [697, -33],
      25: [831, 33],
      26: [831, -33],
      27: [945, 33],
      28: [945, -33],
      29: [953.5, 33],
      30: [953.5, -33],
      31: [972, 36],
      32: [972, -36],
    });
    w.__e2ePose = () => ({
      landmarks: [
        Array.from({ length: 33 }, (_, i) => {
          const q = row[i] || [600, 40];
          return { x: (X + q[1]) / W, y: g(q[0]) / H, z: 0, visibility: 0.98 };
        }),
      ],
      segmentationMasks: [{ width: W, height: H, getAsUint8Array: () => m, close() {} }],
    });
    setInterval(
      () => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: 90, gamma: 0 })),
      100,
    );
  });
  await loadState(page, seedState({ lang: "en", testKey: "height", results: {} }));
  await page
    .getByRole("button", { name: /^Start/ })
    .first()
    .click();
  for (const b of await page.locator("#hsDecl input[type=checkbox]").all()) await b.check();
  if (process.env.SHOT) {
    await page.waitForTimeout(6000);
    console.log(
      await page.locator("#hsPill").innerText(),
      "|",
      await page.locator("#hsNote").innerText(),
      "|",
      await page.evaluate(() => JSON.stringify(/** @type {any} */ (window).__a4dbg)).then(x => String(x).slice(0, 700)),
    );
    await page.screenshot({ path: process.env.SHOT + "-setup.png" });
  }
  const why = async () =>
    `${await page.locator("#hsPill").innerText()} | ${await page.locator("#hsNote").innerText()} | ${await page.locator("#hsVideo, #vqNote").allInnerTexts()}`;
  await expect(page.locator("#hsDone"))
    .toBeEnabled({ timeout: 20000 })
    .catch(async e => {
      throw new Error(`Done stayed off: ${await why()}`, { cause: e });
    });
  await page.locator("#hsDone").click();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-ready.png" });
  await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    w.__seen = [];
    setInterval(() => {
      const x = (document.getElementById("jgTimer") || {}).textContent;
      if (x !== undefined && x !== w.__seen[w.__seen.length - 1]) w.__seen.push(x);
    }, 50);
  });
  await page.locator("#jrGo").click();
  if (process.env.SHOT) {
    await page.waitForTimeout(1500);
    await page.screenshot({ path: process.env.SHOT + "-count.png" });
  }
  const open = page.getByRole("button", { name: "Check the lines" });
  await expect(open).toBeVisible({ timeout: 45000 });
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-saved.png" });
  const seen = (await page.evaluate(() => /** @type {any} */ (window).__seen)).join(" ");
  console.log(seen);
  expect(seen).toMatch(/3 2 1 0 s 1 s 2 s 3 s/); // the countdown, then the seconds measured
  const saved = await page.evaluate(() => {
    const st = JSON.parse(localStorage.getItem("sai_ios_state_v5") || "{}"),
      r = /** @type {any} */ (Object.entries(st.results).find(([k]) => k.endsWith(":height")) || [])[1];
    return { band: r.confidence, reasons: r.reasons, again: r.meta.analysis };
  });
  console.log(JSON.stringify(saved));
  expect(saved.again.ok, "the recording was read a second time").toBe(true);
  expect(saved.again.diffCm).toBeLessThan(1);
  expect(Math.abs(saved.again.turnDeg)).toBeLessThan(0.5);
  await open.click();
  const sum = await page.locator(".shot-sum").innerText();
  console.log(sum);
  const cm = Number((/Height in this picture: ([\d.]+)/.exec(sum) || [])[1]);
  expect(sum).toContain("where the wall meets the floor");
  expect(sum).toContain("Wall distance correction −9.");
  expect(Math.abs(cm - (((1034 - 250) * 29.7) / 150 - (22 * (640 - 250)) / 939.4))).toBeLessThan(1.5); // the drawn figure on the drawn sheet, 155.2 cm, less 9.1 for the wall distance; one pixel of the sheet is 1 cm
  expect(sum).toContain("Tilt correction");
  expect(
    await page
      .locator("#shotImg")
      .evaluate(i =>
        /** @type {HTMLImageElement} */ (i).decode().then(() => /** @type {HTMLImageElement} */ (i).naturalWidth),
      ),
  ).toBe(720);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-lines.png" });
  await page.locator("#shotClose").click();
  await expect(page.locator(".shot")).toHaveCount(0);
});
