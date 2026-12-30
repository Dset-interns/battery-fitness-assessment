// The image functions behind motion timing, on synthetic gray pictures with a known answer: a textured background, a
// bright block that
// moves, and a picture shifted by a known amount (a hand-held phone). No video, no person.
import { describe, it, expect } from "vitest";
import { sprShift, sprAt, sprMotion, SPR_W } from "@src/vision/frameMotion.js";
import { rng } from "../../helpers/gen.js";
import { present } from "../../helpers/narrow.js";

/** @typedef {import("@src/shared/types.js").GrayFrame} GrayFrame */
/** @typedef {{ x0: number, w: number, y0: number, h: number }} Block */

const W = 96,
  H = 48;
// A fixed textured background (the same for every call): a random walk along each axis, so the picture is not
// periodic and a shift can be
// seen in the band profiles. Padded, and read with linear interpolation so a fractional shift is possible.
/** @param {number} seed @param {number} n */
const walk = (seed, n) => {
  const r = rng(seed);
  const a = /** @type {number[]} */ ([]);
  let v = 0;
  for (let i = 0; i < n; i++) {
    v += 14 * r();
    v *= 0.985;
    a.push(v);
  }
  return a;
};
const PAD = 40,
  FX = walk(21, W + 2 * PAD),
  FY = walk(22, H + 2 * PAD);
/** @param {number[]} a @param {number} x */
const at1 = (a, x) => {
  const i = Math.floor(x) + PAD,
    f = x - Math.floor(x);
  return a[i] * (1 - f) + a[i + 1] * f;
};
/** @param {number} x @param {number} y */
const bgAt = (x, y) => 128 + at1(FX, x) + at1(FY, y);
/**
 * A gray picture of the background shifted right by `dx` and down by `dy` pixels (fractions allowed), with an
 * optional bright block at x0..x0+bw.
 * @param {{ dx?: number, dy?: number, block?: Block|null }} [o]
 * @returns {GrayFrame}
 */
function picture({ dx = 0, dy = 0, block = null } = {}) {
  const g = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let v = bgAt(x - dx, y - dy);
      if (block && x >= block.x0 && x < block.x0 + block.w && y >= block.y0 && y < block.y0 + block.h) v = 250;
      g[y * W + x] = Math.max(0, Math.min(255, Math.round(v)));
    }
  return { g, w: W, h: H };
}

describe("sprAt", () => {
  const g = Uint8Array.from([0, 100, 200, 100, 0, 100, 200, 100, 0]),
    w = 3,
    h = 3;
  it("reads a pixel and interpolates between pixels", () => {
    expect(sprAt(g, w, h, 1, 0)).toBe(100);
    expect(sprAt(g, w, h, 0.5, 0)).toBe(50);
    expect(sprAt(g, w, h, 1.5, 0)).toBe(150);
  });
  it("is NaN outside the picture", () => {
    expect(sprAt(g, w, h, -0.1, 0)).toBeNaN();
    expect(sprAt(g, w, h, 0, 2.1)).toBeNaN();
    expect(sprAt(g, w, h, 2.1, 0)).toBeNaN();
  });
});

describe("sprShift", () => {
  it("finds no shift between two identical pictures", () => {
    const a = picture(),
      s = sprShift(a, picture());
    expect(Math.abs(s.x)).toBeLessThan(0.05);
    expect(Math.abs(s.y)).toBeLessThan(0.05);
  });
  for (const [dx, dy] of [
    [3, 0],
    [-4, 2],
    [0, -3],
    [2, 2],
  ]) {
    it(`finds a whole-pixel shift of (${dx}, ${dy}) to within a fifth of a pixel`, () => {
      const s = sprShift(picture(), picture({ dx, dy }));
      if (dx) expect(s.okx).toBe(true); // an axis with no shift has nothing to vote for, so it is reported as not measured, with a shift of 0
      if (dy) expect(s.oky).toBe(true);
      expect(Math.abs(s.x - dx)).toBeLessThan(0.2);
      expect(Math.abs(s.y - dy)).toBeLessThan(0.2);
    });
  }
  it("finds a half-pixel shift to within a quarter of a pixel", () => {
    const s = sprShift(picture(), picture({ dx: 2.5 }));
    expect(Math.abs(s.x - 2.5)).toBeLessThan(0.25);
  });
  it("is not fooled by a runner covering one band: the shift is still the camera's", () => {
    const s = sprShift(picture(), picture({ dx: 3, block: { x0: 40, w: 10, y0: 4, h: 8 } }));
    expect(Math.abs(s.x - 3)).toBeLessThan(0.3);
  });
  it("gives no shift, and says so, for a picture with no texture", () => {
    const flat = { g: new Uint8Array(W * H).fill(128), w: W, h: H };
    const s = sprShift(flat, flat);
    expect(s).toMatchObject({ x: 0, y: 0, okx: false, oky: false });
  });
});

describe("sprMotion", () => {
  /** @param {number} x0 @returns {Block} */
  const block = x0 => ({ x0, w: 8, y0: 20, h: 10 });
  it("gives nothing when the sizes differ or there is no previous picture", () => {
    expect(sprMotion(null, picture())).toBeNull();
    expect(sprMotion({ g: new Uint8Array(4), w: 2, h: 2 }, picture())).toBeNull();
  });
  it("sees no motion between identical pictures", () => {
    const r = present(sprMotion(picture(), picture()));
    expect(r.e).toBe(0);
    expect(r.n).toBe(0);
    expect(r.cx).toBeNull();
  });
  it("places the moving block: the motion centre is the middle of the changed pixels, as a fraction of the width", () => {
    const r = present(sprMotion(picture({ block: block(20) }), picture({ block: block(30) })));
    expect(r.n).toBeGreaterThan(100);
    // The changed pixels are the old and the new position of the block: x 20..27 and 30..37, so their middle is 28.5
    // (pixel index) of 96.
    expect(r.cx).toBeCloseTo(28.5 / W, 2);
    expect(r.e).toBeCloseTo(r.n / (W * H), 12);
  });
  it("reports the position in the reference frame's coordinates when the camera moved", () => {
    const ref = picture();
    const prev = picture({ block: block(20) });
    prev.G = { x: 0, y: 0 };
    const cur = picture({ dx: 4, block: block(34) }); // the whole picture moved 4 px right; the runner moved 10 px in the picture
    const r = present(sprMotion(prev, cur, 22, ref));
    expect(r.gx).toBeCloseTo(4 / W, 2);
    // the runner's change in the reference frame: x 20..27 -> 30..37 again (34 - 4 = 30), so the same centre as when
    // the camera is still
    expect(Math.abs(present(r.cx) - 28.5 / W)).toBeLessThan(0.02);
  });
  it("is not led astray by sensor noise below the threshold", () => {
    const r1 = rng(2),
      noisy = () => {
        const p = picture();
        for (let i = 0; i < p.g.length; i++) p.g[i] = Math.max(0, Math.min(255, p.g[i] + Math.round(8 * r1())));
        return p;
      };
    const r = present(sprMotion(noisy(), noisy()));
    expect(r.e).toBeLessThan(0.01);
  });
  it("analyses at a width of 256 pixels by default", () => {
    expect(SPR_W).toBe(256);
  });
});
