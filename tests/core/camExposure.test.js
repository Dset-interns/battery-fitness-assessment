// The camera keeps 30 fps in a dim room (src/core/camExposure.js): synthetic numbers only.
import { describe, it, expect } from "vitest";
import { exposurePlan, MAX_EXPOSURE_30FPS } from "@src/core/camExposure.js";

describe("exposurePlan", () => {
  it("a lit room (10 ms) is left alone", () => { expect(exposurePlan({ exposureTime: 100, iso: 100, isoMax: 16000 })).toBeNull(); });
  it("just at 1/30 s is left alone", () => { expect(exposurePlan({ exposureTime: 333, iso: 400, isoMax: 16000 })).toBeNull(); });
  it("a dim room (50 ms at ISO 800): 32 ms and the gain raised by the same factor, so the brightness is kept", () => {
    const p = exposurePlan({ exposureTime: 500, iso: 800, isoMin: 100, isoMax: 16000 });
    expect(p).toEqual({ exposureTime: MAX_EXPOSURE_30FPS, iso: 1250 });
    expect((p?.exposureTime ?? 0) * (p?.iso ?? 0)).toBeCloseTo(500 * 800, -2);
  });
  it("the gain never goes past the camera's limit", () => { expect(exposurePlan({ exposureTime: 3000, iso: 6400, isoMax: 16000 })?.iso).toBe(16000); });
  it("an unknown gain or exposure: nothing is changed (a manual exposure could only darken the picture)", () => {
    expect(exposurePlan({ exposureTime: 500, iso: null })).toBeNull();
    expect(exposurePlan({ exposureTime: null, iso: 800 })).toBeNull();
  });
});
