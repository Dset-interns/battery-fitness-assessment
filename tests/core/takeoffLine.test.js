// The take-off line candidates (src/core/takeoffLine.js) on synthetic floors only.
import { describe, it, expect } from "vitest";
import { lineCandidates, snapX, floorBand, TL_BAND, TL_SNAP_SHARE } from "@src/core/takeoffLine.js";

const W = 480, H = 270;
/** a grey floor with a little noise, and stripes [x0, x1) of value v in the rows from y0 down */
function floor(/** @type {Array<{x0: number, x1: number, v: number}>} */ stripes, y0 = 150, noise = 3) {
  const g = new Uint8Array(W * H); let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = y < y0 ? 140 : 90; for (const s of stripes) if (y >= y0 && x >= s.x0 && x < s.x1) v = s.v;
    g[y * W + x] = Math.max(0, Math.min(255, v + (rnd() - 0.5) * 2 * noise));
  }
  return g;
}

describe("lineCandidates", () => {
  it("a white tape across the lane (8 px wide at x 200): its two edges are the strongest candidates", () => {
    const c = lineCandidates(floor([{ x0: 200, x1: 208, v: 220 }]), W, H);
    expect(c.length).toBeGreaterThanOrEqual(2);
    const xs = c.slice(0, 2).map(q => Math.round(q.x * W)).sort((a, b) => a - b);
    expect(Math.abs(xs[0] - 199.5)).toBeLessThan(2.5); expect(Math.abs(xs[1] - 207.5)).toBeLessThan(2.5);
  });
  it("a plain floor: no candidate", () => { expect(lineCandidates(floor([]), W, H)).toEqual([]); });
  it("a stripe above the searched band is not a candidate", () => {
    expect(lineCandidates(floor([{ x0: 200, x1: 208, v: 220 }], 260), W, H, [0.3, 0.6])).toEqual([]);
  });
});

describe("snapX and floorBand", () => {
  it("snaps to the nearest candidate within the limit, else stays", () => {
    const c = [{ x: 0.40 }, { x: 0.43 }];
    expect(snapX(c, 0.42)).toBe(0.43); expect(snapX(c, 0.405)).toBe(0.40); expect(snapX([{ x: 0.40 }], 0.40 + TL_SNAP_SHARE * 0.9)).toBe(0.40); expect(snapX(c, 0.6)).toBeNull();
  });
  it("the band follows the sheet's bottom edge, or is the default", () => {
    expect(floorBand(null)).toEqual([...TL_BAND]);
    const b = floorBand(0.8); expect(b[0]).toBeLessThan(0.8); expect(b[1]).toBeGreaterThan(0.8);
  });
});
