// KHOJ Test 1 (Height): "Objective: To measure the perpendicular distance from the feet to the vertex". With no
// height reading in the clip there is no distance to give:
// the attempt is a technical rejection (no attempt used) with a reason code, never a "valid" result with value NaN
// (reject audit, 11 Dec). Synthetic frames only.
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";
import { renderReason } from "@src/scoring/reasons.js";
import { rejectionClass, attemptUsesSlot } from "@src/protocol/rejections.js";

const NOW = 1_800_000_000_000;
const ATH = { id: 1, age: 16, gender: "M" };
const TEST = { key: "height", number: 1, attempts: 1, unit: "cm", mode: "AI" };
/** @type {ReturnType<typeof loadLegacy>} */
let L;
beforeAll(async () => {
  L = loadLegacy({
    ...(await moduleGlobals()),
    t: tEn,
    BUILD_ID: "test-build",
    Date: { now: () => NOW },
    state: { lang: "en", athletes: [], results: {}, calib: {} },
  });
});
const frames = (/** @type {(i: number) => unknown} */ cm, n = 30) =>
  Array.from({ length: n }, (_, i) => ({
    postureOk: true,
    t: i * 100,
    cm: cm(i),
    headRoll: 2,
    estDistM: 2.5,
    cmPerPx: 0.25,
    bodyPx: 680,
    calibMethod: "a4",
    vertexSource: "segmentation_mask",
    vertexY: 300,
    vertexEstimateY: 300,
    eyesSeen: true,
    scaleSource: "marker",
    offWallCm: 4,
    postureVerified: true,
  }));
const run = (/** @type {any[]} */ f) => L.computeAttemptResult(TEST, ATH, f, 30, null, {});

describe("Height with no usable reading is a technical rejection, never a valid NaN", () => {
  for (const [name, cm] of /** @type {Array<[string, (i: number) => unknown]>} */ ([
    ["null", () => null],
    ["NaN", () => NaN],
    ["Infinity", () => Infinity],
    ["undefined", () => undefined],
    ["a mix of those", i => [null, NaN, Infinity, undefined][i % 4]],
  ])) {
    it(`posture fine, every cm reading is ${name}: rejected HEIGHT_NO_READING, no value, nothing valid`, () => {
      const r = run(frames(cm));
      expect([r.valid, r.value, r.confidence, r.reasons.map((/** @type {{code: string}} */ x) => x.code)]).toEqual([
        false,
        null,
        "RED",
        ["HEIGHT_NO_READING"],
      ]);
    });
  }
  it("it is technical: no attempt is used (Height has no limit anyway, but the class must be right for the report and the CSV)", () => {
    expect(rejectionClass("HEIGHT_NO_READING")).toEqual({ class: "technical", known: true });
    expect(attemptUsesSlot(run(frames(() => null)))).toBe(false);
  });
  it("one reading is enough to give a finite value: the rule is about none, not about few", () => {
    const r = run(frames(i => (i === 5 ? 170 : null)));
    expect(r.valid).toBe(true);
    expect(Number.isFinite(r.value)).toBe(true);
  });
  it("the reason reads in English and Hindi", () => {
    expect(renderReason({ code: "HEIGHT_NO_READING" }, "en")).toMatch(/height/i);
    expect(renderReason({ code: "HEIGHT_NO_READING" }, "hi")).toMatch(/[ऀ-ॿ]/);
  });
  it("normal readings are unchanged: a steady 170 is valid and 170", () => {
    const r = run(frames(() => 170));
    expect([r.valid, r.value]).toEqual([true, 170]);
  });
});
