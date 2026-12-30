// Vertical jump: standing side-on to the wall, and holding the standing reach (src/tests/vertical-jump).
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { isSideOn, sideOnShare, MIN_SIDE_ON_SHARE } from "@src/tests/vertical-jump/measure.js";
import { STANDING_REACH_HOLD_MS } from "@src/tests/vertical-jump/standingReach.js";
import { SIDE_ON_MAX_SHOULDER_RATIO } from "@src/tests/shared/sideOn.js";

describe("side-on to the wall", () => {
  it("a person seen from the side (ratio 0.2) is side-on; one facing the camera (0.8) is not", () => {
    expect([isSideOn(0.2), isSideOn(0.8)]).toEqual([true, false]);
  });
  it("the limit itself is side-on", () => {
    expect([isSideOn(SIDE_ON_MAX_SHOULDER_RATIO), isSideOn(SIDE_ON_MAX_SHOULDER_RATIO + 0.001)]).toEqual([true, false]);
  });
  it("a missing or non-finite reading is not side-on", () => {
    expect([isSideOn(NaN), isSideOn(undefined), isSideOn(Infinity)]).toEqual([false, false, false]);
  });
  it("the share of frames: 7 of 10 side-on is exactly enough", () => {
    const fr = Array.from({ length: 10 }, (_, i) => ({ shoulderRatio: i < 7 ? 0.2 : 0.9 }));
    expect(sideOnShare(fr)).toEqual({ share: 0.7, ok: true, framesRead: 10 });
    expect(sideOnShare([...fr.slice(1), { shoulderRatio: 0.9 }]).ok).toBe(false);
  });
  it("frames with no reading are not counted, and with none at all nothing is claimed", () => {
    expect(sideOnShare([{}, {}, {}])).toEqual({ share: null, ok: true, framesRead: 0 });
    expect(sideOnShare([{ shoulderRatio: 0.2 }, {}]).framesRead).toBe(1);
  });
  it("is ok exactly when at least the minimum share of frames is side-on (property)", () => {
    fc.assert(
      fc.property(fc.array(fc.double({ min: 0, max: 1.5, noNaN: true }), { minLength: 1, maxLength: 60 }), rs => {
        const r = sideOnShare(rs.map(shoulderRatio => ({ shoulderRatio })));
        return r.ok === rs.filter(isSideOn).length / rs.length >= MIN_SIDE_ON_SHARE;
      }),
      { numRuns: 200 },
    );
  });
});

describe("the standing reach hold", () => {
  it("is 1 s, as the on-screen instruction says", () => {
    expect(STANDING_REACH_HOLD_MS).toBe(1000);
  });
});
