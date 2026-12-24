// The A4 sheet's shape (src/tests/height/sheetShape.js). The corners are those saved with recordings of 23 Dec 2026: numbers only.
import { describe, it, expect } from "vitest";
import { sheetShape, shapeOk, sheetYawDeg, yawToSay } from "@src/tests/height/sheetShape.js";
import { focalPx } from "@src/core/levelScale.js";

const W = 720, H = 1280, pts = (/** @type {number[][]} */ a) => a.map(([x, y]) => ({ x, y }));
describe("the sheet's shape", () => {
  it("the sheets of the readings of 144.2, 144.8, 147.7 and 148.1 cm (152 given) are refused", () => {
    const bad = /** @type {Array<[number[][], number]>} */ ([[[[204.2, 935.1], [100, 936.4], [99.1, 787.8], [203, 786.4]], -2.4], [[[234, 792.4], [135, 792.9], [133, 937.2], [233.8, 937.9]], -2.04],
      [[[224.4, 609.3], [124.9, 607.5], [122.6, 744.1], [222.2, 746.7]], -2.17], [[[199.6, 811.5], [94.7, 813.8], [92.7, 965], [198.6, 965]], -0.87]]);
    for (const [c, p] of bad) expect(shapeOk(sheetShape(pts(c), p, W, H))).toBe(false);
  });
  it("those of 152.1 and 152.7 are used; so is one seen low in the picture by a tilted phone, which looks stretched until the tilt is taken out", () => {
    expect(shapeOk(sheetShape(pts([[232.2, 628.8], [149, 628.4], [146.8, 744.9], [231, 747.3]]), -0.92, W, H))).toBe(true); expect(shapeOk(sheetShape(pts([[124.2, 622.4], [216.9, 621.7], [219.1, 753], [125.5, 751.8]]), -2.1, W, H))).toBe(true);
    const low = pts([[190.8, 845.4], [283.1, 846], [281.4, 983.4], [186, 980.3]]); expect(shapeOk(sheetShape(low, 0, W, H))).toBe(false); expect(shapeOk(sheetShape(low, 4.13, W, H))).toBe(true);
  });
  it("no corners: not a sheet", () => { expect(sheetShape(/** @type {any} */ (null), 0, W, H)).toBeNull(); expect(shapeOk(null)).toBe(false); });
});

describe("the camera's turn from square to the wall", () => {
  const W = 720, H = 1280, f = focalPx(W, H);
  /** an A4 sheet on a wall 250 cm away, its middle at (x, y) cm, the camera turned by yaw (+: to its left, so the right of the wall is nearer) */
  const seen = (/** @type {number} */ yaw, x = -40, y = -10, w = 21, h = 29.7) => [[-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2], [-w / 2, -h / 2]].map(([dx, dy]) => {
    const a = yaw * Math.PI / 180, X = x + dx, Z = 250, xc = X * Math.cos(a) + Z * Math.sin(a), zc = Z * Math.cos(a) - X * Math.sin(a); return { x: W / 2 + f * xc / zc, y: H / 2 - f * (y + dy) / zc }; });
  it("read from the two sides, upright and lying sheet, whichever corner comes first", () => {
    for (const yaw of [-10, -5, 0, 4, 8]) for (const q of [seen(yaw), seen(yaw, 30, 20), seen(yaw, -40, -10, 29.7, 21)]) for (const c of [q, [...q.slice(1), q[0]], [...q].reverse()]) expect(Math.abs(/** @type {number} */ (sheetYawDeg(c, W, H)) - yaw)).toBeLessThan(1.6);
    expect(sheetYawDeg(null, W, H)).toBeNull(); expect(sheetYawDeg([{ x: 0, y: 0 }], W, H)).toBeNull(); expect(sheetYawDeg([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }], W, H)).toBeNull();
  });
  it("said only when the middle of enough looks is large", () => {
    expect(yawToSay([9, 9, 9, 9])).toBeNull(); expect(yawToSay([1, 2, 9, -1, 0])).toBeNull(); expect(yawToSay([6, 5, 7, 6, -1])).toBe(6); expect(yawToSay([-6, -5, -7, -6, 1])).toBe(-6);
  });
});
