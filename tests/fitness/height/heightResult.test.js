// Height, one recording (src/tests/height/result.js): synthetic frames only.
import { describe, it, expect } from "vitest";
import { heightAttemptResult } from "@src/tests/height/result.js";
import { HEIGHT_GREEN_SPREAD_CM, HEIGHT_VALID_SPREAD_CM } from "@src/scoring/bands.js";

/** a frame that passed the checks: head top from the mask agreeing with the estimate, ears and eyes seen */
const f = (/** @type {number} */ cm, /** @type {Record<string, any>} */ o = {}) => ({
  postureOk: true,
  cm,
  cmPerPx: 0.25,
  bodyPx: Math.round(cm / 0.25),
  estDistM: 2.5,
  calibMethod: "a4",
  vertexSource: "segmentation_mask",
  vertexY: 300,
  vertexEstimateY: 302,
  headRoll: 1,
  eyesSeen: true,
  postureVerified: true,
  ...o,
});
const R = (/** @type {any[]} */ frames) =>
  /** @type {Record<string, any>} */ (heightAttemptResult(frames, { buildId: "t" }));

describe("Height result", () => {
  it("no frame with a reading is a rejection with HEIGHT_NO_READING", () => {
    expect(heightAttemptResult([], { buildId: "t" })).toEqual({ reject: "HEIGHT_NO_READING" });
  });
  it("steady frames, head measured and seen: green, A4 method, the median of the steadiest window", () => {
    const r = R(Array.from({ length: 20 }, (_, i) => f(148 + (i % 3) * 0.1)));
    expect(r.valid).toBe(true);
    expect(r.confidence).toBe("GREEN");
    expect(r.value).toBeCloseTo(148.1, 1);
    expect(r.method.code).toBe("METHOD_HEIGHT_A4");
    expect(r.reasons).toEqual([]);
  });
  it("the walk-in and step-out frames are left out by the steadiest window", () => {
    const frames = [f(120), f(130), f(140), ...Array.from({ length: 14 }, () => f(150)), f(170), f(180)];
    expect(R(frames).value).toBe(150);
  });
  it("head top estimated (no mask): amber with HEIGHT_VERTEX_ESTIMATED", () => {
    const r = R(Array.from({ length: 10 }, () => f(150, { vertexSource: "joint_ratio_regression" })));
    expect(r.confidence).toBe("AMBER");
    expect(r.reasons.map((/** @type {any} */ x) => x.code)).toContain("HEIGHT_VERTEX_ESTIMATED");
  });
  it("ears not seen: amber with HEIGHT_HEAD_ROLL_UNVERIFIED", () => {
    const r = R(Array.from({ length: 10 }, () => f(150, { headRoll: null })));
    expect(r.confidence).toBe("AMBER");
    expect(r.reasons.map((/** @type {any} */ x) => x.code)).toContain("HEIGHT_HEAD_ROLL_UNVERIFIED");
  });
  it(`readings spread over ${HEIGHT_GREEN_SPREAD_CM} cm are amber, over ${HEIGHT_VALID_SPREAD_CM} cm not valid (HEIGHT_UNSTEADY, no number)`, () => {
    const wide = (/** @type {number} */ d) => R(Array.from({ length: 10 }, (_, i) => f(150 + (i % 2 ? d : -d) / 2)));
    const amber = wide(HEIGHT_GREEN_SPREAD_CM + 0.5);
    expect(amber.confidence).toBe("AMBER");
    const bad = wide(HEIGHT_VALID_SPREAD_CM + 1);
    expect(bad.valid).toBe(false);
    expect(bad.value).toBeNull();
    expect(bad.reasons[0].code).toBe("HEIGHT_UNSTEADY");
  });
});
