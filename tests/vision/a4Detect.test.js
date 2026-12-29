import { describe, it, expect } from "vitest";
import { detectA4, agree, A4_RATIO } from "@src/vision/sheet/a4Detect.js";

const W = 240,
  H = 427;
/** A wall of the given gray with a little noise, then shapes drawn on it. @param {number} wall */
function scene(wall = 110) {
  const g = new Uint8Array(W * H);
  for (let i = 0; i < g.length; i++) g[i] = wall + ((i * 7919) % 9) - 4;
  return g;
}
/** a filled rectangle of gray `v`; @param {Uint8Array} g @param {number} cx @param {number} cy @param {number} lng @param {number} shrt @param {number} deg @param {number} [v] @param {boolean} [vertical]
 * , centre (cx,cy), long side `lng`, short side `shrt`, turned by `deg` degrees. */
function rect(g, cx, cy, lng, shrt, deg, v = 235, vertical = true) {
  const a = (deg * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = x - cx,
        dy = y - cy,
        u = dx * c + dy * s,
        w = -dx * s + dy * c;
      const [hl, hs] = vertical ? [shrt / 2, lng / 2] : [lng / 2, shrt / 2];
      if (Math.abs(u) <= hl && Math.abs(w) <= hs) g[y * W + x] = v;
    }
}

describe("detectA4", () => {
  it("finds a white sheet on a darker wall and gives its long side and the two ends of it", () => {
    const g = scene();
    rect(g, 150, 200, 60, 60 / A4_RATIO, 4);
    const r = detectA4(g, W, H);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(Math.abs(r.longPx - 60)).toBeLessThan(3);
      expect(Math.abs(r.shortPx - 60 / A4_RATIO)).toBeLessThan(3);
      expect(Math.hypot(r.ends[0].x - r.ends[1].x, r.ends[0].y - r.ends[1].y)).toBeCloseTo(r.longPx, 0);
    }
  });
  it("finds it lying down as well as standing, and turned further", () => {
    const g = scene();
    rect(g, 100, 150, 70, 70 / A4_RATIO, 25, 235, false);
    const r = detectA4(g, W, H);
    expect(r.ok).toBe(true);
    if (r.ok) expect(Math.abs(r.longPx - 70)).toBeLessThan(3.5);
  });
  it("leaves out a person-shaped bright strip, a big bright square and a thin line, and still finds the sheet", () => {
    const g = scene();
    rect(g, 40, 200, 220, 40, 0, 230); // a tall strip: ratio 5.5
    rect(g, 170, 60, 60, 60, 0, 230); // a square window: ratio 1
    rect(g, 120, 340, 90, 3, 0, 240, false); // a thin line
    rect(g, 170, 250, 56, 56 / A4_RATIO, 0);
    const r = detectA4(g, W, H);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(Math.abs(r.longPx - 56)).toBeLessThan(3);
      expect(Math.abs((r.ends[0].x + r.ends[1].x) / 2 - 170)).toBeLessThan(3);
    }
  });
  it("does not find a sheet that is not brighter than the wall, or no sheet at all", () => {
    const g = scene(200);
    rect(g, 150, 200, 60, 60 / A4_RATIO, 0, 205);
    expect(detectA4(g, W, H).ok).toBe(false);
    expect(detectA4(scene(), W, H).ok).toBe(false);
  });
  it("does not take a bright rectangle of the wrong shape for a sheet", () => {
    const g = scene();
    rect(g, 150, 200, 80, 80 / 1.0, 0); // a square
    expect(detectA4(g, W, H).ok).toBe(false);
  });
});

describe("agree", () => {
  const sheet = () => {
    const g = scene();
    rect(g, 150, 200, 60, 60 / A4_RATIO, 0);
    const r = detectA4(g, W, H);
    if (!r.ok) throw new Error("no sheet");
    return r;
  };
  it("keeps a result that repeats, and drops one that jumps about or has too few pictures", () => {
    const a = sheet(),
      b = sheet();
    expect(agree([a, b], W)).not.toBe(null);
    expect(agree([a], W)).toBe(null);
    const moved = {
      ...b,
      ends: /** @type {[any, any]} */ ([
        { x: b.ends[0].x + 40, y: b.ends[0].y },
        { x: b.ends[1].x + 40, y: b.ends[1].y },
      ]),
    };
    expect(agree([a, moved], W)).toBe(null);
  });
});
