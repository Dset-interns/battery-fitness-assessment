// The broad jump and the ball throw read from the pictures of a recording, on drawn scenes with a known distance.
// What is drawn is computed in e2e/helpers/drawnScene.mjs: no footage. The browser is needed for its canvas only.
import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";

const SCENE = fs.readFileSync(path.resolve(import.meta.dirname, "../../helpers/drawnScene.mjs"), "utf8");
const CROP = fs.readFileSync(path.resolve(import.meta.dirname, "../../../web/src/camera/athleteCrop.js"), "utf8");
const DRAWS = "  if (out.width !== px) {";
const js = (/** @type {string} */ body) => ({ contentType: "text/javascript", body });

test.beforeEach(async ({ page }) => {
  expect(CROP, "the place where the model's square is noted").toContain(DRAWS);
  await page.route("**/empty.html", r => r.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
  await page.route("**/drawnScene.js", r => r.fulfill(js(SCENE)));
  await page.route("**/src/camera/mp4Frames.js", r => r.fulfill(js('export { openFrames } from "/drawnScene.js";')));
  await page.route("**/src/camera/readPictures.js", r => r.fulfill(js('export { picturesAt } from "/drawnScene.js";')));
  const noted = CROP.replace(DRAWS, `  globalThis.__square = { ...s };\n${DRAWS}`);
  await page.route("**/src/camera/athleteCrop.js", r => r.fulfill(js(noted)));
  await page.goto("/empty.html");
});

/**
 * A jump from x = -100 to 77 cm at 3.0 to 3.6 s. The front toe before it is at -77 (17 to the toe, 4 of shoe, the far
 * foot 2 ahead), the rear heel after it at 67 (5 to the heel, 5 of shoe): 144 cm.
 * @param {import("@playwright/test").Page} page @param {{dir?: 1|-1, how?: string, pitch?: number}} [o]
 */
const jump = (page, { dir = 1, how = "", pitch = -6 } = {}) =>
  page.evaluate(
    async ({ dir, how, pitch }) => {
      const at = (/** @type {string} */ f) => import(f);
      const { TALL, model, readMask, show } = await at("/drawnScene.js");
      const { readBroad } = await at("/src/tests/broad-jump/read.js");
      const gone = (/** @type {number} */ t) => (how === "stays" ? 0 : Math.min(1, Math.max(0, (t - 3000) / 600)));
      const after = { moved: { x: 9, y: 5 }, "other room": { x: 300, y: 140 } }[how] || { x: 0, y: 0 };
      show({
        body: (/** @type {number} */ t) => {
          const u = gone(t);
          return { x: dir * (-100 + 177 * u), z: 400, dir, lift: 160 * u * (1 - u) };
        },
        move: (/** @type {number} */ t) => (t > 3200 ? after : { x: 0, y: 0 }),
      });
      const r = await readBroad(new Blob([]), {
        pose: model,
        still: model,
        readMask,
        turn: 0,
        standMs: 2000,
        airMs: 3000,
        landedMs: 3600,
        heightCm: TALL,
        pitchUpDeg: pitch,
        rollDeg: 0,
        fPx: 900,
      });
      return r.ok ? { cm: r.read.cm, camHeightCm: r.read.camHeightCm } : { why: r.why };
    },
    { dir, how, pitch },
  );

/**
 * A ball let go at 3.0 s, 200 cm over the floor, at 380 cm/s sideways and 330 cm/s up, without drag. Its middle comes
 * to
 * 10 cm over the floor (its radius) after 1.044 s: 397 cm on, and 2 cm more from the rear heel: 399 cm.
 * @param {import("@playwright/test").Page} page @param {{dir?: 1|-1, how?: string}} [o]
 */
const toss = (page, { dir = 1, how = "" } = {}) =>
  page.evaluate(
    async ({ dir, how }) => {
      const at = (/** @type {string} */ f) => import(f);
      const { TALL, model, readMask, show, toPicture } = await at("/drawnScene.js");
      const { readThrow } = await at("/src/tests/ball-throw/read.js");
      const GO = 3000;
      const Z = 600;
      const share = (/** @type {number} */ t, /** @type {number} */ a, /** @type {number} */ b) =>
        Math.min(1, Math.max(0, (t - a) / (b - a)));
      const hand = (/** @type {number} */ t) => {
        const up = share(t, 2500, GO);
        return { x: 6 - 18 * up, h: 70 + 130 * up - 100 * share(t, GO, GO + 400) };
      };
      const land = (330 + Math.sqrt(330 ** 2 + 2 * 981 * 190)) / 981;
      const ball = (/** @type {number} */ t) => {
        const held = hand(Math.min(t, GO));
        const s = Math.max(0, t - GO) / 1000;
        const fly = Math.min(s, land);
        const roll = 60 * Math.min(Math.max(0, s - land), 0.6);
        return { x: dir * (-260 - held.x + 380 * fly + roll), h: held.h + 330 * fly - 490.5 * fly ** 2, z: Z, r: 10 };
      };
      show({
        body: (/** @type {number} */ t) => ({ x: -dir * 260, z: Z, dir: -dir, hand: hand(t) }),
        ball: how === "no ball" ? null : ball,
        film: how !== "no film",
      });
      const middle = toPicture({ x: -dir * 260, h: 80, z: Z });
      const r = await readThrow(new Blob([]), {
        pose: model,
        still: model,
        readMask,
        turn: 0,
        standMs: 2000,
        swingMs: [2600, 3050],
        releaseMs: GO,
        heightCm: TALL,
        pitchUpDeg: -6,
        rollDeg: 0,
        fPx: 900,
        kg: 2,
        square: { x: middle.x - 230, y: middle.y - 230, side: 460, w: 1280 },
      });
      return r.ok ? { cm: r.read.cm, releaseCm: r.read.releaseCm, faces: r.read.facesThrow } : { why: r.why };
    },
    { dir, how },
  );

test.describe("broad jump", () => {
  for (const dir of /** @type {const} */ ([1, -1]))
    test(`144 cm to the ${dir > 0 ? "right" : "left"} is read within 1.5 cm`, async ({ page }) => {
      const r = await jump(page, { dir });
      expect(Math.abs(/** @type {number} */ (r.cm) - 144)).toBeLessThan(1.5);
      expect(Math.abs(/** @type {number} */ (r.camHeightCm) - 100)).toBeLessThan(2);
    });
  test("a phone that moved a little between the pictures changes nothing", async ({ page }) => {
    expect(Math.abs(/** @type {number} */ ((await jump(page, { how: "moved" })).cm) - 144)).toBeLessThan(1.5);
  });
  test("nothing is guessed: no jump, another room, no tilt", async ({ page }) => {
    expect(await jump(page, { how: "stays" })).toEqual({ why: "still" });
    expect(await jump(page, { how: "other room" })).toEqual({ why: "moved" });
    expect(await jump(page, { pitch: NaN })).toEqual({ why: "size" });
  });
});

test.describe("ball throw", () => {
  for (const dir of /** @type {const} */ ([1, -1]))
    test(`399 cm to the ${dir > 0 ? "right" : "left"} is read within 2.5 %, thrown backwards`, async ({ page }) => {
      const r = await toss(page, { dir });
      expect(Math.abs(/** @type {number} */ (r.cm) - 399) / 399).toBeLessThan(0.025);
      expect(r.releaseCm).not.toBeNull();
      expect(r.faces).toBe(false);
    });
  test("nothing is guessed: no ball, no film", async ({ page }) => {
    expect(await toss(page, { how: "no ball" })).toEqual({ why: "flight" });
    expect(await toss(page, { how: "no film" })).toEqual({ why: "clip" });
  });
});
