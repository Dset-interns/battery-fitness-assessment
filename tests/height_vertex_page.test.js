// KHOJ Test 1 (Height) through the page's scorer: "Objective: To measure the perpendicular distance from the feet to the vertex",
// "Requirements: Stadiometer (or steel ruler or tape measure placed against a wall)". Green needs the vertex MEASURED (person mask) and a
// wall or tape reference; an estimated head top is amber with HEIGHT_VERTEX_ESTIMATED; a mask that disagrees with the estimate is amber
// with HEIGHT_VERTEX_DISAGREE (the mask is never silently dropped); a head check that cannot be done is amber with a reason.
// Synthetic frames only; nothing here uses footage of a person.
import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { loadLegacy, tEn, moduleGlobals } from "./helpers/legacy.js";
import { CATALOGUE, renderReason, placeholders } from "@src/core/reasons.js";
import { VERTEX_DISAGREE_MAX_CM } from "@src/measure/heightVertex.js";

const NOW = 1_800_000_000_000;
const ATH = { id: 1, age: 16, gender: "M" };
const TEST = { key: "height", number: 1, attempts: 1, unit: "cm", mode: "AI" };
const CM_PER_PX = 0.25;
/** @type {ReturnType<typeof loadLegacy>} */
let L;
beforeAll(async () => {
  const state = { lang: "en", athletes: [], results: {}, calib: {} };
  L = loadLegacy({ ...(await moduleGlobals()), t: tEn, BUILD_ID: "test-build", Date: { now: () => NOW }, state });
});
/** @param {Record<string, unknown>} [o] frame fields; n frames, steady at 170 cm, measured from the mask, agreeing, tape reference */
const frames = (o = {}, n = 30) => Array.from({ length: n }, (_, i) => ({
  postureOk: true, t: i * 100, cm: 170, headRoll: 2, estDistM: 2.5, cmPerPx: CM_PER_PX, bodyPx: 680, calibMethod: "tape",
  vertexSource: "segmentation_mask", vertexY: 300, vertexEstimateY: 300, eyesSeen: true, scaleSource: "marker", offWallCm: 4, postureVerified: true, ...o,
}));
const run = (/** @type {any[]} */ f) => L.computeAttemptResult(TEST, ATH, f, 30, null, {});
const codes = (/** @type {any} */ r) => r.reasons.map((/** @type {any} */ x) => x.code);

describe('KHOJ Test 1: "the vertex of the head" - the band of a height', () => {
  it("green: vertex measured from the mask, agreeing with the estimate, tape reference, steady", () => {
    const r = run(frames());
    expect([r.confidence, codes(r)]).toEqual(["GREEN", []]);
    expect(r.audit[0].params.vertex).toBe("segmentation_mask");
  });
  for (const calibMethod of ["tape", "wall", "sticky150", "a4marker"]) {
    it(`a head top estimated from body proportions is never green (${calibMethod} reference): HEIGHT_VERTEX_ESTIMATED`, () => {
      const r = run(frames({ calibMethod, vertexSource: "joint_ratio_regression" }));
      expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["HEIGHT_VERTEX_ESTIMATED"]]);
      expect(r.value).toBe(170);
      expect(r.audit[0].params.vertex).toBe("joint_ratio_regression");
    });
  }
  it('"tape measure placed against a wall": no reference means no green, even with the mask (HEIGHT_NO_REFERENCE alone)', () => {
    expect(codes(run(frames({ calibMethod: "distance" })))).toEqual(["HEIGHT_NO_REFERENCE"]);
  });
  it("both missing: both reasons, reference first", () => {
    expect(codes(run(frames({ calibMethod: "distance", vertexSource: "joint_ratio_regression" })))).toEqual(["HEIGHT_NO_REFERENCE", "HEIGHT_VERTEX_ESTIMATED"]);
  });
  it("a mask that sits more than VERTEX_DISAGREE_MAX_CM from the estimate is amber, with both numbers in the reason", () => {
    const gapPx = (VERTEX_DISAGREE_MAX_CM + 0.5) / CM_PER_PX;
    const r = run(frames({ vertexEstimateY: 300 + gapPx }));
    expect([r.confidence, codes(r)]).toEqual(["AMBER", ["HEIGHT_VERTEX_DISAGREE"]]);
    expect(r.reasons[0].params).toMatchObject({ maxCm: VERTEX_DISAGREE_MAX_CM });
    expect(r.reasons[0].params.diffCm).toBeGreaterThan(VERTEX_DISAGREE_MAX_CM);
    expect(r.value).toBe(170);                            // the mask number is kept, not replaced by the estimate
    expect(renderReason(r.reasons[0], "en")).toMatch(/person outline/i);
  });
  it("a mask exactly VERTEX_DISAGREE_MAX_CM from the estimate is still green", () => {
    expect(run(frames({ vertexEstimateY: 300 + VERTEX_DISAGREE_MAX_CM / CM_PER_PX })).confidence).toBe("GREEN");
  });
  it("legs not in view: the posture is unverified (existing rule, still amber)", () => { expect(codes(run(frames({ postureVerified: false })))).toEqual(["HEIGHT_POSTURE_UNVERIFIED"]); });
  it("ears not seen: the head roll cannot be checked, so it is amber with a reason, not a roll of 0", () => {
    const r = run(frames({ headRoll: null }));
    expect([r.confidence, codes(r)]).toEqual(["AMBER", ["HEIGHT_HEAD_ROLL_UNVERIFIED"]]);
  });
  it("eyes not seen (the nose stood in): amber with a reason", () => {
    const r = run(frames({ eyesSeen: false }));
    expect([r.confidence, codes(r)]).toEqual(["AMBER", ["HEIGHT_EYES_NOT_SEEN"]]);
  });
  it("a frame that carries no vertex information at all is not green (fail closed)", () => {
    const r = run(frames({ vertexSource: undefined, vertexY: undefined, vertexEstimateY: undefined }));
    expect([r.confidence, codes(r)]).toEqual(["AMBER", ["HEIGHT_VERTEX_ESTIMATED"]]);
  });
  it("a rejected (unsteady) height still carries no number and only HEIGHT_UNSTEADY, whatever the vertex", () => {
    const r = run(frames({ vertexSource: "joint_ratio_regression" }).map((f, i) => ({ ...f, cm: 170 + (i % 2 ? 4 : -4) })));
    expect([r.valid, r.value, codes(r)]).toEqual([false, null, ["HEIGHT_UNSTEADY"]]);
  });
});

describe("the new reason codes are in both languages, with their numbers", () => {
  for (const code of ["HEIGHT_VERTEX_ESTIMATED", "HEIGHT_VERTEX_DISAGREE", "HEIGHT_HEAD_ROLL_UNVERIFIED", "HEIGHT_EYES_NOT_SEEN"]) {
    it(code, () => {
      const e = CATALOGUE[code];
      expect(e).toMatchObject({ kind: "reason" });
      expect(e.en.length).toBeGreaterThan(10);
      expect(/[ऀ-ॿ]/.test(e.hi)).toBe(true);
      const params = Object.fromEntries([...new Set([...placeholders(e.en), ...placeholders(e.hi)])].map(n => [n, 1.5]));
      for (const lang of /** @type {const} */ (["en", "hi"])) expect(renderReason({ code, params }, lang)).not.toMatch(/\{|undefined|NaN/);
    });
  }
});

describe("the page: no silent clamp, and the frames carry what the verdict needs", () => {
  const src = fs.readFileSync(path.resolve(import.meta.dirname, "../ios/iphone-pwa/index.html"), "utf8");
  it("the +-10 % clamp that dropped the mask is gone", () => {
    expect(src).not.toContain("maxSkullY");
    expect(src).not.toMatch(/1\.08 \* crownOffsetPx/);
    expect(src).not.toMatch(/0\.88 \* crownOffsetPx/);
  });
  it("the vertex is chosen by the pure selectVertex over the named search window", () => {
    expect(src).toMatch(/selectVertex\(\{ eyeY, crownOffsetPx, maskTopY \}\)/);
    expect(src).toMatch(/vertexSearchWindow\(eyeY, crownOffsetPx\)/);
  });
  it("all three frame results (wall mark, wall stadiometer, floor zone) carry vertexEstimateY and eyesSeen", () => {
    expect((src.match(/vertexEstimateY,/g) || []).length).toBeGreaterThanOrEqual(3);
    expect((src.match(/eyesSeen,/g) || []).length).toBeGreaterThanOrEqual(3);
  });
  it("the head roll is null, not 1.5, when the ears are not seen", () => { expect(src).not.toMatch(/: 1\.5;\s*\n\s*\n\s*\/\/ -{10,}\s*\n\s*\/\/ MOTION/); expect(src).toMatch(/const headRoll = .*\n.*\n\s*: null;/); });
});
