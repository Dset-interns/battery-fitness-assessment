// Field tuning (src/app/tuning.js): saved values in range are used, anything else falls back to the code's defaults.
import { describe, it, expect } from "vitest";
import { readTuning, tuningChanges, TUNE_DEFAULTS, TUNE_FIELDS } from "@src/app/tuning.js";
import { CAMERA_MOVE_MAX_FRACTION, cameraMoved } from "@src/vision/calibration.js";
import { liveStep, freshState, LOCK_SAMPLES } from "@src/vision/sheet/liveA4.js";

describe("readTuning", () => {
  it("nothing saved, or unreadable text: the defaults, which are the code's own values", () => {
    expect(readTuning(null)).toEqual(TUNE_DEFAULTS);
    expect(readTuning("{not json")).toEqual(TUNE_DEFAULTS);
    expect(TUNE_DEFAULTS.moveFraction).toBe(CAMERA_MOVE_MAX_FRACTION);
    expect(TUNE_DEFAULTS.lockSamples).toBe(LOCK_SAMPLES);
  });
  it("a value in range is used; one out of range or of the wrong kind is not", () => {
    const t = readTuning(JSON.stringify({ moveFraction: 0.05, lockSamples: 99, stillDy: "x", exposureGuard: false }));
    expect(t.moveFraction).toBe(0.05);
    expect(t.lockSamples).toBe(LOCK_SAMPLES);
    expect(t.stillDy).toBe(TUNE_DEFAULTS.stillDy);
    expect(t.exposureGuard).toBe(false);
    expect(tuningChanges(t)).toEqual({ moveFraction: 0.05, exposureGuard: false });
  });
  it("every field's default lies inside its own range", () => {
    for (const f of TUNE_FIELDS) {
      const d = /** @type {number} */ (/** @type {any} */ (TUNE_DEFAULTS)[f.key]);
      expect(d).toBeGreaterThanOrEqual(f.min);
      expect(d).toBeLessThanOrEqual(f.max);
    }
  });
});

describe("the tuned limits reach the checks", () => {
  it("cameraMoved: a 3 % shift moves the phone at the default 2 %, not at 5 %", () => {
    const sh = { x: 0.03 * 100, y: 0, okx: true, oky: true };
    expect(cameraMoved(sh, 100, 100)).toBe(true);
    expect(cameraMoved(sh, 100, 100, 0.05)).toBe(false);
  });
  it("liveStep: with 2 frames asked for, a steady sheet locks on the second frame", () => {
    const seen = [
      {
        longPx: 120,
        mid: { x: 100, y: 300 },
        ends: [
          { x: 100, y: 240 },
          { x: 100, y: 360 },
        ],
        corners: [],
        kind: "upright",
      },
    ];
    const ctx = { w: 720, opticsPx: 120, lockSamples: 2 };
    const a = liveStep(freshState(), /** @type {any} */ (seen), ctx);
    const b = liveStep(a.st, /** @type {any} */ (seen), ctx);
    expect(a.lock).toBeNull();
    expect(b.lock).not.toBeNull();
  });
});
