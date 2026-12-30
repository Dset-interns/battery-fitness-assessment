// What a slow phone or a low frame rate does to a green result (src/scoring/confidence.js).
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { effectiveFps, deviceTier, applyPhoneLimits, MIN_FPS_FOR_GREEN } from "@src/scoring/confidence.js";
import { renderReason } from "@src/scoring/reasons.js";
import { LIMITS_TESTS } from "../../helpers/limitsTests.js";

/** @param {number} fps @param {number} [n] */
const frames = (fps, n = 30) => Array.from({ length: n }, (_, i) => ({ t: (i * 1000) / fps }));
const green = {
  valid: true,
  value: 30,
  confidence: "GREEN",
  reasons: /** @type {Array<{code: string}>} */ ([]),
  method: { code: "METHOD_VJUMP" },
  audit: [],
};

describe("the frame rate the analysis saw", () => {
  it("30 fps frames give 30; 12 fps frames give 12", () => {
    expect(effectiveFps(frames(30))).toBeCloseTo(30, 6);
    expect(effectiveFps(frames(12))).toBeCloseTo(12, 6);
  });
  it("is the median gap, so one dropped frame does not change it", () => {
    const f = frames(30);
    f.splice(10, 1);
    expect(effectiveFps(f)).toBeCloseTo(30, 6);
  });
  it("is null with too few frames, or when time does not advance", () => {
    expect(effectiveFps(frames(30, 3))).toBeNull();
    expect(effectiveFps(Array.from({ length: 10 }, () => ({ t: 5 })))).toBeNull();
    expect(effectiveFps([])).toBeNull();
  });
});

describe("device tier from what the pose model ran on", () => {
  it("full on GPU is high, lite on GPU is mid, lite on CPU is low", () => {
    expect([
      deviceTier({ model: "full", delegate: "GPU" }),
      deviceTier({ model: "lite", delegate: "GPU" }),
      deviceTier({ model: "lite", delegate: "CPU" }),
    ]).toEqual(["high", "mid", "low"]);
  });
  it("anything else is unknown, not penalised", () => {
    expect([deviceTier(null), deviceTier({}), deviceTier({ model: "full", delegate: "CPU" })]).toEqual([
      "unknown",
      "unknown",
      "unknown",
    ]);
  });
});

describe("what the phone does to a green result", () => {
  it("a jump at 20 fps is capped at amber, with the frame rate and the need in the reason", () => {
    const r = applyPhoneLimits(green, { testKey: "vertical_jump", fps: 20, tier: "high" });
    expect(r.confidence).toBe("AMBER");
    expect(r.reasons).toEqual([{ code: "FRAME_RATE_LOW", params: { fps: 20, need: 30 } }]);
    expect(renderReason(r.reasons[0], "en")).toContain("frame rate of 20 fps is under the 30 fps this test needs");
    expect(r.method).toBe(green.method); // the method is the measurement's; the cap is a reason
  });
  it("the same jump at 30 fps on a good phone stays green", () => {
    expect(applyPhoneLimits(green, { testKey: "vertical_jump", fps: 30, tier: "high" })).toBe(green);
  });
  it("a nominal 30 fps camera that measures 29.9 is a 30 fps camera: the same one-fps tolerance as the video-quality rule (found by the pose end-to-end test)", () => {
    for (const fps of [29.9, 29.5, 29])
      expect(applyPhoneLimits(green, { testKey: "vertical_jump", fps, tier: "high" }), String(fps)).toBe(green);
    expect(applyPhoneLimits(green, { testKey: "vertical_jump", fps: 28.9, tier: "high" }).confidence).toBe("AMBER");
  });
  it("the same jump at 30 fps on a CPU-only phone is capped for the tier", () => {
    const r = applyPhoneLimits(green, { testKey: "vertical_jump", fps: 30, tier: "low" });
    expect([r.confidence, r.reasons.map(x => x.code)]).toEqual(["AMBER", ["POSE_ON_CPU"]]);
    expect(renderReason(r.reasons[0], "en")).toContain("CPU");
  });
  it("a CPU-only phone is not penalised on a still test: sit-ups at 12 fps are fine", () => {
    expect(applyPhoneLimits(green, { testKey: "sit_ups", fps: 12, tier: "low" })).toBe(green);
  });
  it("sit-ups at 8 fps are capped, at 10 fps they are not", () => {
    expect(applyPhoneLimits(green, { testKey: "sit_ups", fps: 8, tier: "mid" }).confidence).toBe("AMBER");
    expect(applyPhoneLimits(green, { testKey: "sit_ups", fps: 10, tier: "mid" })).toBe(green);
  });
  it("both reasons are given when both apply", () => {
    const r = applyPhoneLimits(green, { testKey: "broad_jump", fps: 14, tier: "low" });
    expect(r.reasons.map(x => x.code)).toEqual(["FRAME_RATE_LOW", "POSE_ON_CPU"]);
  });
  it("an unknown frame rate or tier is not held against the result", () => {
    expect(applyPhoneLimits(green, { testKey: "vertical_jump", fps: null, tier: "unknown" })).toBe(green);
  });
  it("never touches a result that is not green or not valid", () => {
    const amber = { ...green, confidence: "AMBER" },
      bad = { valid: false, confidence: "RED", method: null, reasons: [] };
    expect(applyPhoneLimits(amber, { testKey: "vertical_jump", fps: 5, tier: "low" })).toBe(amber);
    expect(applyPhoneLimits(bad, { testKey: "vertical_jump", fps: 5, tier: "low" })).toBe(bad);
    expect(applyPhoneLimits(null, { testKey: "vertical_jump", fps: 5, tier: "low" })).toBeNull();
  });
  it("does not change the object it was given", () => {
    const before = JSON.stringify(green);
    applyPhoneLimits(green, { testKey: "vertical_jump", fps: 5, tier: "low" });
    expect(JSON.stringify(green)).toBe(before);
  });
  it("never raises a confidence, whatever the inputs (property)", () => {
    const rank = { RED: 0, AMBER: 1, GREEN: 2 };
    fc.assert(
      fc.property(
        fc.constantFrom(...Object.keys(MIN_FPS_FOR_GREEN)),
        fc.option(fc.double({ min: 0, max: 120, noNaN: true }), { nil: null }),
        fc.constantFrom("high", "mid", "low", "unknown"),
        fc.constantFrom("GREEN", "AMBER", "RED"),
        (testKey, fps, tier, c) =>
          rank[applyPhoneLimits({ valid: true, confidence: c, method: "m" }, { testKey, fps, tier }).confidence] <=
          rank[c],
      ),
      { numRuns: 300 },
    );
  });
  it("has a minimum frame rate for every camera test", () => {
    expect(Object.keys(MIN_FPS_FOR_GREEN).sort()).toEqual([...LIMITS_TESTS].sort());
  });
});
