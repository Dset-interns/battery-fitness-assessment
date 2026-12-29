// The number a reason shows is rounded away from the limit it is compared with (m5 of the review of
// structured-results): "2.004 cm over the 2.0 cm"
// must never be written "2.00 cm over 2.00 cm". Only the stored copy is rounded; the band is decided on the unrounded
// number.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { ceilTo, floorTo } from "@src/shared/numeric.js";
import { renderReason } from "@src/scoring/reasons.js";
import { HEIGHT_GREEN_SPREAD_CM, HEIGHT_VALID_SPREAD_CM } from "@src/scoring/bands.js";

describe("ceilTo and floorTo", () => {
  it("round up and down to the decimals asked for", () => {
    expect([ceilTo(3.504, 2), ceilTo(3.5, 2), ceilTo(3.51, 2), ceilTo(10.004, 2), ceilTo(-0.001, 2)]).toEqual([
      3.51, 3.5, 3.51, 10.01, -0,
    ]);
    expect([floorTo(9.996, 2), floorTo(10, 2), floorTo(1.499, 2), floorTo(4.35, 2), floorTo(2.5, 0)]).toEqual([
      9.99, 10, 1.49, 4.35, 2,
    ]);
  });
  it("a number already at that precision does not move, whatever the float error of the last digit (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: -100000, max: 100000 }), n => {
        const x = n / 100;
        expect(ceilTo(x, 2)).toBe(x);
        expect(floorTo(x, 2)).toBe(x);
      }),
      { numRuns: 500 },
    );
  });
  it("ceilTo is never below, floorTo never above, and each is within one step (property)", () => {
    fc.assert(
      fc.property(fc.double({ min: -1000, max: 1000, noNaN: true }), x => {
        expect(ceilTo(x, 2)).toBeGreaterThanOrEqual(x - 1e-9);
        expect(ceilTo(x, 2) - x).toBeLessThan(0.0100001);
        expect(floorTo(x, 2)).toBeLessThanOrEqual(x + 1e-9);
        expect(x - floorTo(x, 2)).toBeLessThan(0.0100001);
      }),
      { numRuns: 500 },
    );
  });
});

describe("a reason never contradicts itself at its limit", () => {
  /** @param {string} text @returns {number[]} */
  const nums = text => (text.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  it("over a maximum: the shown number is above the limit shown, for any value over it (property)", () => {
    fc.assert(
      fc.property(fc.double({ min: 1e-6, max: 0.4, noNaN: true }), d => {
        const spread = ceilTo(HEIGHT_GREEN_SPREAD_CM + d, 2),
          frameMs = ceilTo(40 + d, 2),
          roll = ceilTo(10 + d, 2),
          unsteady = ceilTo(HEIGHT_VALID_SPREAD_CM + d, 2);
        const [a, b] = nums(
          renderReason({ code: "HEIGHT_SPREAD", params: { spread, maxCm: HEIGHT_GREEN_SPREAD_CM } }, "en"),
        );
        expect(a).toBeGreaterThan(b);
        const f = nums(renderReason({ code: "FRAME_TIME_HIGH", params: { frameMs, maxMs: 40 } }, "en"));
        expect(f[0]).toBeGreaterThan(f[1]);
        const r = nums(renderReason({ code: "HEIGHT_HEAD_ROLL", params: { roll, maxDeg: 10 } }, "en"));
        expect(r[0]).toBeGreaterThan(r[1]);
        const u = nums(
          renderReason({ code: "HEIGHT_UNSTEADY", params: { spread: unsteady, maxCm: HEIGHT_VALID_SPREAD_CM } }, "en"),
        );
        expect(u[0]).toBeGreaterThan(u[1]);
      }),
      { numRuns: 300 },
    );
  });
  it("under a minimum: the shown number is below the limit shown (property)", () => {
    fc.assert(
      fc.property(fc.double({ min: 1e-6, max: 0.4, noNaN: true }), d => {
        const ratio = floorTo(1.5 - d, 2),
          seconds = floorTo(10 - d, 2);
        const s = nums(renderReason({ code: "START_SIGNAL_WEAK", params: { ratio, minRatio: 1.5 } }, "en"));
        expect(s[0]).toBeLessThan(s[1]);
        const c = nums(renderReason({ code: "SHORT_CLIP", params: { seconds, minSec: 10 } }, "en"));
        expect(c[0]).toBeLessThan(c[1]);
      }),
      { numRuns: 300 },
    );
  });
  it("the words at the edge: 2.004 cm is 2.01 cm over 2.0 cm; 9.996 s is 9.99 s under 10 s", () => {
    expect(renderReason({ code: "HEIGHT_SPREAD", params: { spread: ceilTo(2.004, 2), maxCm: 2.0 } }, "en")).toBe(
      "The height readings varied by 2.01 cm, over the 2.0 cm allowed for a green result",
    );
    expect(renderReason({ code: "SHORT_CLIP", params: { seconds: floorTo(9.996, 2), minSec: 10 } }, "en")).toMatch(
      /9\.99 s recorded, under the 10 s minimum/,
    );
    expect(renderReason({ code: "SHORT_CLIP", params: { seconds: floorTo(9.996, 2), minSec: 10 } }, "hi")).toMatch(
      /9\.99/,
    );
  });
});
