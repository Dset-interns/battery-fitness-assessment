// The line where the wall meets the floor (src/tests/height/wallFoot.js), on made-up grey strips.
import { describe, it, expect } from "vitest";
import { findWallFoot, createWallFoot, FOOT_N, FOOT_EVERY_MS, FOOT_KEEP_MS } from "@src/tests/height/wallFoot.js";

const W = 720,
  ROWS = 130,
  Y0 = 1000;
const noise = (/** @type {number} */ seed) => {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5;
  };
};
/** @param {(x: number, y: number) => number} f  y: the picture row @param {number} [amp] @param {number} [seed] */
const strip = (f, amp = 6, seed = 1) => {
  const n = noise(seed),
    g = new Float32Array(W * ROWS);
  for (let r = 0; r < ROWS; r++) for (let x = 0; x < W; x++) g[r * W + x] = f(x, Y0 + r) + amp * n();
  return g;
};
const at = { heelY: 1065, xRef: 400, skip: /** @type {[number, number]} */ ([320, 480]), nearPx: 14, slope0: 0 };
const joint =
  (/** @type {number} */ y, slope = 0) =>
  (/** @type {number} */ x, /** @type {number} */ r) =>
    45 + (Math.abs(r - y - slope * (x - 400)) < 1.2 ? 25 : 0);
const find = (/** @type {Float32Array} */ g, a = at) => findWallFoot(g, W, ROWS, Y0, a);

describe("where the wall meets the floor", () => {
  it("a thin light line across a dark wall and floor, level or slanted", () => {
    for (const [y, s] of [
      [1058, 0],
      [1071, 0.015],
      [1066, -0.02],
    ]) {
      const f = /** @type {any} */ (find(strip(joint(y, s))));
      expect(f.kind).toBe("line");
      expect(Math.abs(f.y - y)).toBeLessThanOrEqual(1);
      expect(Math.abs(f.slope - s)).toBeLessThanOrEqual(0.005);
    }
  });
  it("a light wall on a darker floor: the step between them", () => {
    const f = /** @type {any} */ (find(strip((_, r) => (r < 1068 ? 170 : 120))));
    expect(f.kind).toBe("step");
    expect(Math.abs(f.y - 1068)).toBeLessThanOrEqual(1);
  });
  it("a desk in front of a quarter of the wall does not hide it", () => {
    const f = /** @type {any} */ (find(strip((x, r) => (x < 176 ? 120 : joint(1069)(x, r)))));
    expect(Math.abs(f.y - 1069)).toBeLessThanOrEqual(1);
  });
  it("the top of a dark skirting board 10 cm up is not taken", () => {
    expect(find(strip((_, r) => (r < 1030 ? 170 : 40)))).toBeNull();
  });
  it("no line: none is made up, on a plain, a noisy or a speckled wall and floor", () => {
    let wrong = 0;
    for (const amp of [6, 16, 120]) for (let s = 1; s <= 15; s++) if (find(strip(() => 90, amp, s))) wrong++;
    expect(wrong).toBe(0);
  });
  it("a line under the student only, or a wall mostly out of view, is not enough", () => {
    expect(find(strip((x, r) => (x > 300 && x < 500 ? joint(1066)(x, r) : 45)))).toBeNull();
    expect(find(strip(joint(1066)), { ...at, skip: [60, 660] })).toBeNull();
  });
});
describe("followed over the pictures", () => {
  const run = (/** @type {ReturnType<typeof createWallFoot>} */ w, heelY = 1065, y = 1060, t0 = 0) => {
    const b = w.band(heelY, 14, 1280);
    let t = t0;
    for (let i = 0; i < FOOT_N; i++, t += FOOT_EVERY_MS) {
      const n = noise(i + 1),
        g = new Float32Array(W * b.rows);
      for (let k = 0; k < g.length; k++) g[k] = joint(y)(k % W, b.y0 + Math.floor(k / W)) + 6 * n();
      w.add(g, W, { ...at, heelY }, t);
    }
    return t - FOOT_EVERY_MS;
  };
  it("found after enough pictures, kept while nothing is seen, then forgotten", () => {
    const w = createWallFoot();
    expect(w.now(0, 400)).toBeNull();
    const t = run(w);
    expect(Math.abs(/** @type {any} */ (w.now(t, 400)).y - 1060)).toBeLessThanOrEqual(1);
    expect(w.now(t + FOOT_KEEP_MS - 1, 400)).not.toBeNull();
    expect(w.now(t + FOOT_KEEP_MS + 1, 400)).toBeNull();
  });
  it("the guessed heels wander, the line does not", () => {
    const y = [1056, 1065, 1073].map(h => {
      const w = createWallFoot();
      return /** @type {any} */ (w.now(run(w, h, 1064), 400)).y;
    });
    expect(Math.max(...y) - Math.min(...y)).toBeLessThanOrEqual(1);
  });
  it("read no more often than needed, and forgotten when asked", () => {
    const w = createWallFoot();
    expect(w.due(0)).toBe(true);
    const t = run(w);
    expect(w.due(t + 1)).toBe(false);
    expect(w.due(t + FOOT_EVERY_MS)).toBe(true);
    w.reset();
    expect(w.now(t, 400)).toBeNull();
    expect(w.due(t)).toBe(true);
  });
  it("a strip of another size is not used; heels somewhere else start a new strip", () => {
    const w = createWallFoot(),
      a = w.band(1065, 14, 1280);
    w.add(new Float32Array(5), W, at, 0);
    expect(w.now(0, 400)).toBeNull();
    expect(w.band(1070, 14, 1280)).toEqual(a);
    expect(w.band(1165, 14, 1280).y0).toBe(a.y0 + 100);
  });
});
