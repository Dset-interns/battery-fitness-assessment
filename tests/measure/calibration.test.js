import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { calibrationState, usableCalibration, CALIBRATION_MAX_AGE_MS } from "@src/measure/calibration.js";

const NOW = 1_800_000_000_000;
const tape = (o = {}) => ({ cmPerPx: 0.25, method: "tape", frameW: 720, frameH: 1280, at: NOW - 60_000, ...o });

describe("when a reference may be trusted", () => {
  it("a fresh tape reference at the same size is ok", () => { expect(calibrationState(tape(), NOW, 720, 1280)).toBe("ok"); });
  it("nothing stored is none", () => { expect([calibrationState(null, NOW, 720, 1280), calibrationState(undefined, NOW, 720, 1280)]).toEqual(["none", "none"]); });
  it("the assumed camera distance is never a measured reference", () => { expect(calibrationState(tape({ method: "distance" }), NOW, 720, 1280)).toBe("assumed"); });
  it("a reference exactly at the maximum age is still ok; one millisecond older is stale", () => {
    expect(calibrationState(tape({ at: NOW - CALIBRATION_MAX_AGE_MS }), NOW, 720, 1280)).toBe("ok");
    expect(calibrationState(tape({ at: NOW - CALIBRATION_MAX_AGE_MS - 1 }), NOW, 720, 1280)).toBe("stale");
  });
  it("a reference from yesterday is stale", () => { expect(calibrationState(tape({ at: NOW - 24 * 3600_000 }), NOW, 720, 1280)).toBe("stale"); });
  it("a reference with no time is stale: an unknown age fails closed", () => { expect(calibrationState(tape({ at: undefined }), NOW, 720, 1280)).toBe("stale"); });
  it("a reference from the future (the phone's clock was set back) is stale", () => { expect(calibrationState(tape({ at: NOW + 5000 }), NOW, 720, 1280)).toBe("stale"); });
  it("a picture of a different shape is size_changed", () => { expect(calibrationState(tape(), NOW, 1280, 720)).toBe("size_changed"); });
  it("the same shape at another resolution is ok", () => { expect(calibrationState(tape(), NOW, 1080, 1920)).toBe("ok"); });
  it("a non-positive or non-numeric scale is invalid", () => {
    for (const v of [0, -1, NaN, Infinity, "0.25", null]) expect(calibrationState(tape({ cmPerPx: v }), NOW, 720, 1280)).toBe("invalid");
  });
});

describe("the reference to use", () => {
  it("returns the stored reference when it is ok at the same size", () => { const c = tape(); expect(usableCalibration(c, NOW, 720, 1280)).toBe(c); });
  it("scales centimetres per pixel when the same shape is seen at another resolution", () => {
    const r = usableCalibration(tape(), NOW, 1080, 1920);
    expect(r.cmPerPx).toBeCloseTo(0.25 * 1280 / 1920, 12);
  });
  it("returns null for anything that may not be trusted", () => {
    for (const c of [null, tape({ method: "distance" }), tape({ at: NOW - 3 * 3600_000 }), tape({ at: undefined }), tape({ cmPerPx: 0 })]) expect(usableCalibration(c, NOW, 720, 1280)).toBeNull();
    expect(usableCalibration(tape(), NOW, 1280, 720)).toBeNull();
  });
  it("does not change the stored reference", () => { const c = tape(); const before = JSON.stringify(c); usableCalibration(c, NOW, 1080, 1920); expect(JSON.stringify(c)).toBe(before); });
  it("a usable reference is never older than the maximum age (property)", () => {
    fc.assert(fc.property(fc.integer({ min: -1_000_000, max: 4 * 3600_000 }), age => {
      const r = usableCalibration(tape({ at: NOW - age }), NOW, 720, 1280);
      return r === null || (age >= 0 && age <= CALIBRATION_MAX_AGE_MS);
    }), { numRuns: 200 });
  });
});
