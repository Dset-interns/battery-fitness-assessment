import { describe, it, expect } from "vitest";
import { detectFloorLine, agreeFloor, floorCandidates, nearestFloor, FLOOR_MIN_SHARE } from "@old/core/floorLine.js";

const W = 90,
  H = 160;
/** a wall (bright) above row y0 and a floor (darker) below, with noise in the grain */
const scene = (/** @type {number} */ y0, wall = 200, floor = 150, noise = 3) => {
  const g = new Uint8Array(W * H);
  let s = 7;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      g[y * W + x] = (y < y0 ? wall : floor) + ((s >> 16) % (2 * noise + 1)) - noise;
    }
  return g;
};

describe("the wall-floor line", () => {
  it("is found at the step between a bright wall and a darker floor", () => {
    const r = detectFloorLine(scene(120), W, H);
    expect(r.ok).toBe(true);
    expect(Math.abs(/** @type {any} */ (r).y - 120)).toBeLessThanOrEqual(2);
  });
  it("is found when the floor is brighter than the wall", () => {
    const r = detectFloorLine(scene(110, 120, 190), W, H);
    expect(r.ok).toBe(true);
    expect(Math.abs(/** @type {any} */ (r).y - 110)).toBeLessThanOrEqual(2);
  });
  it("the person's columns are left out: a dark figure that runs past the line does not move it", () => {
    const g = scene(120);
    for (let y = 40; y < 150; y++) for (let x = 35; x < 55; x++) g[y * W + x] = 20;
    const r = detectFloorLine(g, W, H, [[33, 57]]);
    expect(r.ok).toBe(true);
    expect(Math.abs(/** @type {any} */ (r).y - 120)).toBeLessThanOrEqual(2);
  });
  it("a plain picture with no step gives no line", () => {
    expect(detectFloorLine(scene(120, 180, 180, 2), W, H)).toEqual({ ok: false, code: "NO_FLOOR_LINE" });
  });
  it("a step in only a small part of the width is not a line", () => {
    const g = scene(200, 180, 180, 2);
    for (let y = 100; y < H; y++) for (let x = 0; x < Math.floor(W * (FLOOR_MIN_SHARE - 0.1)); x++) g[y * W + x] = 90;
    expect(detectFloorLine(g, W, H).ok).toBe(false);
  });
  it("three pictures must agree", () => {
    const f = (/** @type {number} */ y) => ({ ok: /** @type {true} */ (true), y, share: 0.8 });
    expect(agreeFloor([f(120), f(121), f(120.5)], H)).toEqual({ ok: true, y: 120.5 });
    expect(agreeFloor([f(120), f(140), f(120.5)], H).ok).toBe(false);
    expect(agreeFloor([f(120), { ok: false, code: "NO_FLOOR_LINE" }, f(120)], H).ok).toBe(false);
  });
});

describe("several edges: the wall-floor line is the one nearest the feet", () => {
  /** a wall above y0, a floor below, and a dark line (a tile joint) across the floor at yl */
  const two = (/** @type {number} */ y0, /** @type {number} */ yl) => {
    const g = scene(y0);
    for (let y = yl; y < yl + 3; y++) for (let x = 0; x < W; x++) g[y * W + x] = 60;
    return g;
  };
  it("finds both the wall base and a dark tile line", () => {
    const c = floorCandidates(two(110, 135), W, H);
    const ys = c.map(q => q.y);
    expect(ys.some(y => Math.abs(y - 110) <= 3)).toBe(true);
    expect(ys.some(y => y >= 131 && y <= 140)).toBe(true);
  });
  it("the nearest to the feet is taken: feet at 112 give the wall base, not the stronger dark line at 135", () => {
    const c = floorCandidates(two(110, 135), W, H),
      n = nearestFloor(c, 112, 8);
    expect(n).not.toBeNull();
    expect(Math.abs(/** @type {any} */ (n).y - 110)).toBeLessThanOrEqual(3);
  });
  it("nothing is taken when no edge is near", () => {
    expect(nearestFloor(floorCandidates(two(110, 135), W, H), 60, 8)).toBeNull();
  });
  it("a weak white-on-white step (3 grey levels of 5 needed) is not a candidate, a 6-level one is", () => {
    expect(floorCandidates(scene(120, 180, 177, 0), W, H)).toEqual([]);
    expect(floorCandidates(scene(120, 180, 174, 0), W, H).length).toBeGreaterThan(0);
  });
});
