// The numbers of a jump kept for reading from the phone (src/tests/vertical-jump/trace.js).
import { describe, it, expect } from "vitest";
import { jumpTrace } from "@src/tests/vertical-jump/trace.js";

/** @param {number} footY @param {object} [extra] */
const frame = (footY, extra = {}) => ({ postureOk: true, footY, shToFootPx: 400, ...extra });
/** @param {number} n */
const still = n => Array.from({ length: n }, () => frame(1000));

describe("jumpTrace", () => {
  it("reports the lift and the longest airborne run of a clear jump, on a tapped scale", () => {
    const air = Array.from({ length: 6 }, () => frame(900)); // 100 px up for 6 frames
    const t = jumpTrace([...still(30), ...air, ...still(30)], { cmPerPx: 0.2 }, 170);
    expect(t.scale).toBe("tapped");
    expect(t.cmPerPx).toBe(0.2);
    expect(t.maxLiftCm ?? 0).toBeGreaterThan(15);
    expect(t.longestAirRunFrames ?? 0).toBeGreaterThanOrEqual(5);
    expect(t.airRuns).toBe(1);
  });
  it("reports no airborne frames for a person standing still and says the scale came from the body", () => {
    const t = jumpTrace(still(60), null, 170);
    expect(t.scale).toBe("body");
    expect(t.cmPerPx).toBeCloseTo((170 * 0.78) / 400, 3);
    expect(t.maxLiftCm).toBe(0);
    expect(t.longestAirRunFrames).toBe(0);
  });
  it("counts only frames with a usable body, and returns the counts alone for a clip too short to analyse", () => {
    const t = jumpTrace([...still(5), frame(1000, { postureOk: false })], null, 170);
    expect(t).toEqual({ frames: 6, usable: 5, scale: "body", refHeightCm: 170 });
  });
});
