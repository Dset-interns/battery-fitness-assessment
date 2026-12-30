// A white sheet on a pale wall (src/vision/sheet/a4Faint.js). Made-up pictures only.
import { describe, it, expect } from "vitest";
import { faintPlane, createFaintFinder, FAINT_N } from "@src/vision/sheet/a4Faint.js";
import { tileShift } from "@src/vision/sheet/alignPictures.js";
import { findA4 } from "@src/vision/sheet/a4Find.js";

const W = 300,
  H = 400,
  SHEET = { x: 90, y: 150, w: 75, h: 106 };
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
/** a wall at 190 with slow shading, a sheet `step` levels brighter, fresh noise in every picture */
const pictures = (/** @type {number} */ step, n = FAINT_N) =>
  Array.from({ length: n }, () => {
    const g = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const on = x >= SHEET.x && x < SHEET.x + SHEET.w && y >= SHEET.y && y < SHEET.y + SHEET.h;
        g[y * W + x] = Math.round(190 - 0.03 * y + (on ? step : 0) + 2.5 * gauss());
      }
    return g;
  });
const upright = (/** @type {ArrayLike<number>} */ g) =>
  findA4(/** @type {any} */ (g), W, H).filter(c => c.kind === "upright");

describe("a sheet almost the colour of the wall", () => {
  const four = pictures(4);
  it("one picture does not show it (why this module exists)", () => {
    expect(upright(four[0])).toHaveLength(0);
  });
  it("the averaged picture does, at the right place and length", () => {
    const found = upright(faintPlane(four, W, H));
    expect(found.length).toBeGreaterThan(0);
    expect(Math.abs(found[0].longPx - SHEET.h)).toBeLessThan(1);
    expect(Math.abs((found[0].ends[0].x + found[0].ends[1].x) / 2 - (SHEET.x + SHEET.w / 2))).toBeLessThan(2);
  });
  it("a wall with no sheet stays empty", () => {
    expect(upright(faintPlane(pictures(0), W, H))).toHaveLength(0);
  });
  it("a phone that moves while the pictures are taken gives no sheet, not a wrong one", () => {
    const moved = four.map((g, k) => {
      const o = new Uint8Array(W * H).fill(190);
      for (let y = 0; y < H; y++) for (let x = 0; x + 5 * k < W; x++) o[y * W + x + 5 * k] = g[y * W + x];
      return o;
    });
    for (const c of upright(faintPlane(moved, W, H))) expect(Math.abs(c.longPx - SHEET.h)).toBeLessThan(3);
  });
});

describe("createFaintFinder: colour pictures, a phone in the hand", () => {
  /** a wall with a textured floor and cupboard, the sheet, and the whole picture moved by (dx, dy) */
  const colour = (
    /** @type {number[]} */ wall,
    /** @type {number[]|null} */ paper,
    /** @type {number} */ dx,
    /** @type {number} */ dy,
  ) => {
    const d = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const X = x + dx,
          Y = y + dy,
          on = paper && X >= SHEET.x && X < SHEET.x + SHEET.w && Y >= SHEET.y && Y < SHEET.y + SHEET.h,
          z = 2 * gauss(),
          i = 4 * (y * W + x);
        const c =
          Y > 320 || X > 230
            ? [70 + 40 * Math.sin(X / 7) * Math.sin(Y / 9), 80, 90 + 30 * Math.sin(X / 11 + Y / 13)]
            : on
              ? paper
              : wall;
        for (let k = 0; k < 3; k++) d[i + k] = c[k] + z;
      }
    return d;
  };
  const run = (/** @type {number[]} */ wall, /** @type {number[]|null} */ paper, shake = 0) => {
    const f = createFaintFinder();
    let k = 0;
    for (; k < FAINT_N; k++) f.push(colour(wall, paper, shake * (k % 3), -shake * (k % 4)), W, H);
    return { ...f.find(null), dx: shake * ((k - 1) % 3) };
  };
  it("paper darker than a cream wall is found, held still or shaking, at its place in the last picture", () => {
    for (const shake of [0, 3]) {
      const r = run([200, 190, 168], [184, 183, 184], shake);
      expect(r.found.length).toBeGreaterThan(0);
      expect(Math.abs(r.found[0].longPx - SHEET.h)).toBeLessThan(1.5);
      expect(Math.abs((r.found[0].ends[0].x + r.found[0].ends[1].x) / 2 - (SHEET.x + SHEET.w / 2 - r.dx))).toBeLessThan(
        2,
      );
    }
  });
  it("a bare wall gives nothing, nor does a brown board of the same shape", () => {
    expect(run([200, 190, 168], null, 3).found).toEqual([]);
    expect(run([200, 190, 168], [150, 120, 90]).found).toEqual([]);
  });
  it("a sheet seen once is looked for there first, and still found after it has moved elsewhere", () => {
    const f = createFaintFinder(),
      put = (/** @type {number} */ dy) => {
        for (let k = 0; k < FAINT_N; k++) f.push(colour([200, 190, 168], [184, 183, 184], 0, dy), W, H);
        return f.find(null).found[0];
      };
    const a = put(0),
      b = put(0),
      c = put(-60);
    expect(Math.abs(b.longPx - a.longPx)).toBeLessThan(0.5);
    expect(Math.abs(c.ends[0].y - a.ends[0].y - 60)).toBeLessThan(2);
  });
  it("too few pictures, or a restart, gives nothing", () => {
    const f = createFaintFinder();
    for (let k = 0; k < FAINT_N; k++) f.push(colour([200, 190, 168], [184, 183, 184], 0, 0), W, H);
    f.reset();
    expect(f.find(null)).toEqual({ found: [], way: "" });
  });
  it("a blank wall cannot be followed", () => {
    const g = { g: new Uint8Array(W * H).fill(190), w: W, h: H };
    expect(tileShift(g, g, { x: 0, y: 0 }, 4, 40)).toBeNull();
  });
});
