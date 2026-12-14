import { describe, it, expect } from "vitest";
import { levelScale, levelRowOf, focalPx } from "@src/core/levelScale.js";

const W = 720, H = 1280, f = focalPx(W, H), D = 3;
/** the row of a point on a flat wall at height h (m, level with the camera's lens), camera pitched up by th degrees */
const row = (/** @type {number} */ h, /** @type {number} */ th) => H / 2 - f * Math.tan(Math.atan(h / D) - th * Math.PI / 180);

describe("a tilted phone: the scale from a sheet high on the wall", () => {
  const sheetTop = 0.70, sheetBot = 0.70 - 0.297 * 1, body0 = -1.0, body1 = 0.63;      // metres from the lens; the sheet is 0.297 m long, the body is 1.63 m
  for (const th of [0, 3, 6, -6]) {
    const ends = [{ x: 480, y: row(sheetTop, th) }, { x: 480, y: row(sheetBot, th) }];
    const rawPx = Math.hypot(0, ends[1].y - ends[0].y), yTop = row(body1, th), ySole = row(body0, th);
    const plain = 0.297 / rawPx * (ySole - yTop), fixed = levelScale({ refCm: 29.7, ends, rawPx, pitch0: th }, th, yTop, ySole, W, H);
    it(`pitch ${th} deg: the corrected height is within 0.5% of 163 cm`, () => { expect(fixed).not.toBeNull(); expect(Math.abs(/** @type {number} */ (fixed) * (ySole - yTop) - 163) / 163).toBeLessThan(0.005); });
    if (th !== 0) it(`pitch ${th} deg: the plain scale is wrong by several %`, () => { expect(Math.abs(plain * 100 - 163) / 163).toBeGreaterThan(0.02); });
  }
  it("with no pitch known, or a silly one, it returns null and the plain scale stays", () => {
    const ends = [{ x: 480, y: 400 }, { x: 480, y: 500 }];
    expect(levelScale({ refCm: 29.7, ends, rawPx: 100, pitch0: NaN }, 2, 300, 900, W, H)).toBeNull();
    expect(levelScale({ refCm: 29.7, ends, rawPx: 100, pitch0: 2 }, 40, 300, 900, W, H)).toBeNull();
  });
  it("level camera: rows are unchanged", () => { expect(levelRowOf(700, 0, W, H)).toBe(700); });
});
