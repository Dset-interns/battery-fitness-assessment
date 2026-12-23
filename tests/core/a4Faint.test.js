// A white sheet on a pale wall (src/core/a4Faint.js). Made-up pictures only.
import { describe, it, expect } from "vitest";
import { faintPlane, FAINT_N } from "@src/core/a4Faint.js";
import { findA4 } from "@src/core/a4Find.js";

const W = 300, H = 400, SHEET = { x: 90, y: 150, w: 75, h: 106 };
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
/** a wall at 190 with slow shading, a sheet `step` levels brighter, fresh noise in every picture */
const pictures = (/** @type {number} */ step, n = FAINT_N) => Array.from({ length: n }, () => {
  const g = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const on = x >= SHEET.x && x < SHEET.x + SHEET.w && y >= SHEET.y && y < SHEET.y + SHEET.h; g[y * W + x] = Math.round(190 - 0.03 * y + (on ? step : 0) + 2.5 * gauss()); }
  return g;
});
const upright = (/** @type {ArrayLike<number>} */ g) => findA4(/** @type {any} */ (g), W, H).filter(c => c.kind === "upright");

describe("a sheet almost the colour of the wall", () => {
  const four = pictures(4);
  it("one picture does not show it (why this module exists)", () => { expect(upright(four[0])).toHaveLength(0); });
  it("the averaged picture does, at the right place and length", () => {
    const found = upright(faintPlane(four, W, H)); expect(found.length).toBeGreaterThan(0);
    expect(Math.abs(found[0].longPx - SHEET.h)).toBeLessThan(1);
    expect(Math.abs((found[0].ends[0].x + found[0].ends[1].x) / 2 - (SHEET.x + SHEET.w / 2))).toBeLessThan(2);
  });
  it("a wall with no sheet stays empty", () => { expect(upright(faintPlane(pictures(0), W, H))).toHaveLength(0); });
  it("a phone that moves while the pictures are taken gives no sheet, not a wrong one", () => {
    const moved = four.map((g, k) => { const o = new Uint8Array(W * H).fill(190); for (let y = 0; y < H; y++) for (let x = 0; x + 5 * k < W; x++) o[y * W + x + 5 * k] = g[y * W + x]; return o; });
    for (const c of upright(faintPlane(moved, W, H))) expect(Math.abs(c.longPx - SHEET.h)).toBeLessThan(3);
  });
});
