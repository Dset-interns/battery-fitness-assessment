// When a saved scale may still be trusted (src/vision/calibration.js).
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { present } from "../../helpers/narrow.js";
import {
  calibrationState,
  usableCalibration,
  cameraMoved,
  CALIBRATION_MAX_AGE_MS,
  CAMERA_MOVE_MAX_FRACTION,
} from "@src/vision/calibration.js";

const NOW = 1_800_000_000_000;
const tape = (o = {}) => ({ cmPerPx: 0.25, method: "tape", frameW: 720, frameH: 1280, at: NOW - 60_000, ...o });

describe("when a reference may be trusted", () => {
  it("a fresh tape reference at the same size is ok", () => {
    expect(calibrationState(tape(), NOW, 720, 1280)).toBe("ok");
  });
  it("nothing stored is none", () => {
    expect([calibrationState(null, NOW, 720, 1280), calibrationState(undefined, NOW, 720, 1280)]).toEqual([
      "none",
      "none",
    ]);
  });
  it("the assumed camera distance is never a measured reference", () => {
    expect(calibrationState(tape({ method: "distance" }), NOW, 720, 1280)).toBe("assumed");
  });
  it("a reference exactly at the maximum age is still ok; one millisecond older is stale", () => {
    expect(calibrationState(tape({ at: NOW - CALIBRATION_MAX_AGE_MS }), NOW, 720, 1280)).toBe("ok");
    expect(calibrationState(tape({ at: NOW - CALIBRATION_MAX_AGE_MS - 1 }), NOW, 720, 1280)).toBe("stale");
  });
  it("a reference from yesterday is stale", () => {
    expect(calibrationState(tape({ at: NOW - 24 * 3600_000 }), NOW, 720, 1280)).toBe("stale");
  });
  it("a reference with no time is stale: an unknown age fails closed", () => {
    expect(calibrationState(tape({ at: undefined }), NOW, 720, 1280)).toBe("stale");
  });
  it("a reference from the future (the phone's clock was set back) is stale", () => {
    expect(calibrationState(tape({ at: NOW + 5000 }), NOW, 720, 1280)).toBe("stale");
  });
  it("a picture of a different shape is size_changed", () => {
    expect(calibrationState(tape(), NOW, 1280, 720)).toBe("size_changed");
  });
  it("the same shape at another resolution is ok", () => {
    expect(calibrationState(tape(), NOW, 1080, 1920)).toBe("ok");
  });
  it("a non-positive or non-numeric scale is invalid", () => {
    for (const v of [0, -1, NaN, Infinity, "0.25", null])
      expect(calibrationState(tape({ cmPerPx: v }), NOW, 720, 1280)).toBe("invalid");
  });
});

describe("the reference to use", () => {
  it("returns the stored reference when it is ok at the same size", () => {
    const c = tape();
    expect(usableCalibration(c, NOW, 720, 1280)).toBe(c);
  });
  it("scales centimetres per pixel when the same shape is seen at another resolution", () => {
    const r = present(usableCalibration(tape(), NOW, 1080, 1920));
    expect(r.cmPerPx).toBeCloseTo((0.25 * 1280) / 1920, 12);
  });
  it("returns null for anything that may not be trusted", () => {
    for (const c of [
      null,
      tape({ method: "distance" }),
      tape({ at: NOW - 3 * 3600_000 }),
      tape({ at: undefined }),
      tape({ cmPerPx: 0 }),
    ])
      expect(usableCalibration(c, NOW, 720, 1280)).toBeNull();
    expect(usableCalibration(tape(), NOW, 1280, 720)).toBeNull();
  });
  it("does not change the stored reference", () => {
    const c = tape();
    const before = JSON.stringify(c);
    usableCalibration(c, NOW, 1080, 1920);
    expect(JSON.stringify(c)).toBe(before);
  });
  it("a usable reference is never older than the maximum age (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: -1_000_000, max: 4 * 3600_000 }), age => {
        const r = usableCalibration(tape({ at: NOW - age }), NOW, 720, 1280);
        return r === null || (age >= 0 && age <= CALIBRATION_MAX_AGE_MS);
      }),
      { numRuns: 200 },
    );
  });
});

describe("a reference expires on a new session and when the camera moves, as well as with age (owner decision 2 Dec)", () => {
  const ctx = (o = {}) => ({ sessionId: "S1", moved: false, ...o });
  it("a reference set in this session, with the camera where it was, is ok", () => {
    expect(calibrationState(tape({ session: "S1" }), NOW, 720, 1280, ctx())).toBe("ok");
  });
  it("a reference from another session is other_session, even if it is fresh", () => {
    expect(calibrationState(tape({ session: "S0" }), NOW, 720, 1280, ctx())).toBe("other_session");
    expect(usableCalibration(tape({ session: "S0" }), NOW, 720, 1280, ctx())).toBeNull();
  });
  it("a reference with no session stamp fails closed: it is other_session", () => {
    expect(calibrationState(tape(), NOW, 720, 1280, ctx())).toBe("other_session");
  });
  it("a camera that has moved since the reference was set voids it", () => {
    expect(calibrationState(tape({ session: "S1" }), NOW, 720, 1280, ctx({ moved: true }))).toBe("moved");
    expect(usableCalibration(tape({ session: "S1" }), NOW, 720, 1280, ctx({ moved: true }))).toBeNull();
  });
  it("age still wins first: an old reference is stale whatever the session", () => {
    expect(calibrationState(tape({ session: "S1", at: NOW - 3 * 3600_000 }), NOW, 720, 1280, ctx())).toBe("stale");
  });
  it("without a context the older rules apply unchanged", () => {
    expect(calibrationState(tape(), NOW, 720, 1280)).toBe("ok");
  });
  it("the assumed distance is still only assumed, in any session", () => {
    expect(calibrationState(tape({ method: "distance", session: "S0" }), NOW, 720, 1280, ctx())).toBe("assumed");
  });
});

describe("cameraMoved", () => {
  const W = 256,
    H = 144;
  it("is false for no shift, a missing measurement, or a shift under the limit", () => {
    expect(cameraMoved({ x: 0, y: 0, okx: false, oky: false }, W, H)).toBe(false);
    expect(cameraMoved(null, W, H)).toBe(false);
    expect(cameraMoved({ x: W * CAMERA_MOVE_MAX_FRACTION * 0.9, y: 0, okx: true, oky: false }, W, H)).toBe(false);
  });
  it("is true for a sideways or an up-down shift over the limit, in either direction", () => {
    expect(cameraMoved({ x: W * CAMERA_MOVE_MAX_FRACTION * 1.2, y: 0, okx: true, oky: false }, W, H)).toBe(true);
    expect(cameraMoved({ x: -W * CAMERA_MOVE_MAX_FRACTION * 1.2, y: 0, okx: true, oky: false }, W, H)).toBe(true);
    expect(cameraMoved({ x: 0, y: H * CAMERA_MOVE_MAX_FRACTION * 1.2, okx: false, oky: true }, W, H)).toBe(true);
  });
  it("ignores an axis that was not measured, however large its value", () => {
    expect(cameraMoved({ x: 99, y: 99, okx: false, oky: false }, W, H)).toBe(false);
  });
  it("is a symmetric function of the sign of the shift (property)", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -50, max: 50, noNaN: true }),
        fc.double({ min: -30, max: 30, noNaN: true }),
        (x, y) =>
          cameraMoved({ x, y, okx: true, oky: true }, W, H) ===
          cameraMoved({ x: -x, y: -y, okx: true, oky: true }, W, H),
      ),
      { numRuns: 100 },
    );
  });
});
