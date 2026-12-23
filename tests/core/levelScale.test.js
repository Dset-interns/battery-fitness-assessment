import { describe, it, expect } from "vitest";
import { levelScale, levelRowOf, focalPx, levelLengthCm } from "@src/core/levelScale.js";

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

describe("a body in front of the wall the sheet is on", () => {
  // the lens at camH cm, D cm from the wall; a student of 153 cm: the top of the head 10 cm and the heels 3 cm in front of the wall; the sheet on the wall
  const seen = (/** @type {number} */ h, /** @type {number} */ dist, /** @type {number} */ camH, /** @type {number} */ th) => H / 2 - f * Math.tan(Math.atan((h - camH) / dist) - th * Math.PI / 180);
  for (const [dist, camH, th] of [[217, 80, -1], [217, 120, 0], [250, 100, 4], [300, 60, -3]]) it(`${dist} cm from the wall, lens at ${camH} cm, pitch ${th}: 153 cm reads 153; taken as flat on the wall it reads 3 cm or more too tall`, () => {
    const ends = [{ x: 200, y: seen(130, dist, camH, th) }, { x: 200, y: seen(100.3, dist, camH, th) }], rawPx = ends[1].y - ends[0].y, yTop = seen(153, dist - 10, camH, th), ySole = seen(0, dist - 3, camH, th), ref = { refCm: 29.7, ends, rawPx, pitch0: th };
    const cm = (/** @type {any} */ front) => /** @type {number} */ (levelScale(ref, th, yTop, ySole, W, H, front)) * (ySole - yTop);
    expect(Math.abs(cm({ headCm: 10, heelCm: 3 }) - 153)).toBeLessThan(0.3); expect(cm(undefined)).toBeGreaterThan(156);
  });
});

describe("a length between two dots, with the tilt put right", () => {
  it("a 1 m rod low on the wall, measured from a sheet high on the wall with the phone tilted 6 degrees, reads 100 cm; plain it does not", () => {
    const th = 6, ends = [{ x: 480, y: row(0.7, th) }, { x: 480, y: row(0.7 - 0.297, th) }], rawPx = Math.hypot(0, ends[1].y - ends[0].y);
    const p = { x: 300, y: row(-0.2, th) }, q = { x: 300, y: row(-1.2, th) };
    const cm = levelLengthCm({ refCm: 29.7, ends, rawPx, pitch0: th }, p, q, th, W, H), plain = 29.7 / rawPx * Math.hypot(0, q.y - p.y);
    expect(Math.abs(/** @type {number} */ (cm) - 100)).toBeLessThan(0.6); expect(Math.abs(plain - 100)).toBeGreaterThan(2);
  });
  it("no tilt reading: null", () => { expect(levelLengthCm({ refCm: 29.7, ends: [{ x: 1, y: 1 }, { x: 1, y: 100 }], rawPx: 99, pitch0: NaN }, { x: 0, y: 0 }, { x: 0, y: 300 }, 3, W, H)).toBeNull(); });
});

describe("the sign, from a real check on a phone (14/15 Dec): a 1 m rod low on the wall, the sheet higher, the phone reading -5", () => {
  const ends = [{ x: 532.83, y: 633.04 }, { x: 537.76, y: 727.16 }], p = { x: 484, y: 652 }, q = { x: 489, y: 973 };
  it("with the camera pitch taken as +5 (up) the rod reads about 101 cm; with -5 it reads 106, further from 100 than the plain 103.7", () => {
    const plain = 29.7 / 91.934 * Math.hypot(q.x - p.x, q.y - p.y);
    expect(plain).toBeCloseTo(103.7, 0);
    expect(Math.abs(/** @type {number} */ (levelLengthCm({ refCm: 29.7, ends, rawPx: 91.934, pitch0: 5.2 }, p, q, 5.1, W, H)) - 100)).toBeLessThan(1.5);
    expect(/** @type {number} */ (levelLengthCm({ refCm: 29.7, ends, rawPx: 91.934, pitch0: -5.2 }, p, q, -5.1, W, H))).toBeGreaterThan(plain);
  });
});
