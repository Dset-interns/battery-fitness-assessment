// The scale for the sit-up heel check: the athlete's MEASURED height from this session's Test 1 (STEP2 J-E2: "a typed
// height does not count").
import { describe, it, expect } from "vitest";
import { measuredHeightCm } from "@src/tests/shared/measuredHeight.js";

const SESSION = 1_000_000;
const camera = (/** @type {object} */ o = {}) => ({
  valid: true,
  value: 171.5,
  method: { code: "METHOD_HEIGHT_WALL" },
  video: { decl: { at: SESSION + 60_000 } },
  ...o,
});

describe("measuredHeightCm", () => {
  it("accepts a height measured by the camera in this session", () => {
    expect(measuredHeightCm(camera(), SESSION)).toBe(171.5);
    for (const code of ["METHOD_HEIGHT_A4", "METHOD_HEIGHT_TAPE", "METHOD_HEIGHT_DISTANCE"])
      expect(measuredHeightCm(camera({ method: { code } }), SESSION), code).toBe(171.5);
  });
  it("does not accept a typed height (manual entry or override), even in this session", () => {
    expect(measuredHeightCm(camera({ method: { code: "METHOD_MANUAL_ENTRY" } }), SESSION)).toBeNull();
    expect(measuredHeightCm(camera({ method: { code: "METHOD_MANUAL_OVERRIDE" } }), SESSION)).toBeNull();
    expect(measuredHeightCm({ valid: true, value: 170, method: { code: "METHOD_MANUAL_ENTRY" } }, SESSION)).toBeNull();
  });
  it("does not accept a height from another session, or one with no time on it (fail closed)", () => {
    expect(measuredHeightCm(camera({ video: { decl: { at: SESSION - 1 } } }), SESSION)).toBeNull();
    expect(measuredHeightCm(camera({ video: undefined }), SESSION)).toBeNull();
    expect(measuredHeightCm(camera({ video: { decl: {} } }), SESSION)).toBeNull();
  });
  it("needs a session start", () => {
    expect(measuredHeightCm(camera(), undefined)).toBeNull();
    expect(measuredHeightCm(camera(), NaN)).toBeNull();
  });
  it("does not accept a rejected result or a value outside 90 to 220 cm (a bad reading would scale wrongly)", () => {
    expect(measuredHeightCm(camera({ valid: false }), SESSION)).toBeNull();
    expect(measuredHeightCm(camera({ value: 89.9 }), SESSION)).toBeNull();
    expect(measuredHeightCm(camera({ value: 220.1 }), SESSION)).toBeNull();
    expect(measuredHeightCm(camera({ value: NaN }), SESSION)).toBeNull();
    expect(measuredHeightCm(camera({ value: 90 }), SESSION)).toBe(90);
    expect(measuredHeightCm(camera({ value: 220 }), SESSION)).toBe(220);
  });
  it("fails closed: a result that does not say valid: true is not used (a missing valid is not valid)", () => {
    expect(measuredHeightCm(camera({ valid: undefined }), SESSION)).toBeNull();
    expect(measuredHeightCm(camera({ valid: "yes" }), SESSION)).toBeNull();
    expect(measuredHeightCm(camera({ valid: true }), SESSION)).toBe(171.5);
  });
  it("gives null for no result at all", () => {
    expect(measuredHeightCm(undefined, SESSION)).toBeNull();
    expect(measuredHeightCm(null, SESSION)).toBeNull();
  });
});
