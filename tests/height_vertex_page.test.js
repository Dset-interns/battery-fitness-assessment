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
import { syncAttemptText } from "@src/export/syncText.js";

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
  for (const code of ["HEIGHT_VERTEX_ESTIMATED", "HEIGHT_VERTEX_DISAGREE", "HEIGHT_HEAD_ROLL_UNVERIFIED", "HEIGHT_EYES_NOT_SEEN", "HEIGHT_SCALE_FROM_ATHLETE"]) {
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

describe('round 2, F-1: "Stadiometer (or steel ruler or tape measure placed against a wall)" - a scale typed from the athlete\'s own height is not a reference', () => {
  it("calibMethod person with a measured head top is AMBER with HEIGHT_SCALE_FROM_ATHLETE, and keeps its number", () => {
    const r = run(frames({ calibMethod: "person" }));
    expect([r.valid, r.confidence, codes(r), r.value]).toEqual([true, "AMBER", ["HEIGHT_SCALE_FROM_ATHLETE"], 170]);
    expect(r.method).not.toBeNull();
    expect(renderReason(r.reasons[0], "en")).toMatch(/own (typed )?height/i);
  });
  it("person and an estimated head top: both reasons, scale first", () => {
    expect(codes(run(frames({ calibMethod: "person", vertexSource: "joint_ratio_regression" })))).toEqual(["HEIGHT_SCALE_FROM_ATHLETE", "HEIGHT_VERTEX_ESTIMATED"]);
  });
  it("the references that can be green are tape, wall, sticky150 and a4marker, nothing else", () => {
    const green = ["tape", "wall", "sticky150", "a4marker", "person", "distance", undefined].filter(m => run(frames({ calibMethod: m })).confidence === "GREEN");
    expect(green).toEqual(["tape", "wall", "sticky150", "a4marker"]);
  });
});

describe("round 2, F-4: the audit and the band follow the attempt's verdict over the steadiest window, not the last frame", () => {
  /** plateau: the first `win` frames (cm 170, so the first and steadiest window); tail: the rest, cm noisy so it never beats the plateau */
  const attempt = (/** @type {number} */ n, /** @type {number} */ win, /** @type {(i: number) => boolean} */ plateauMask, /** @type {boolean} */ tailMask) =>
    Array.from({ length: n }, (_, i) => frames({
      cm: i < win ? 170 : 170 + (i % 2 ? 3 : -3),
      vertexSource: (i < win ? plateauMask(i) : tailMask) ? "segmentation_mask" : "joint_ratio_regression",
    }, 1)[0]);
  it("plateau of 17 frames: 13 measured (76 %, under 80 %), the last frames measured: estimated, audit says so", () => {
    const r = run(attempt(30, 17, i => i >= 4, true));
    expect([r.confidence, codes(r), r.audit[0].params.vertex]).toEqual(["AMBER", ["HEIGHT_VERTEX_ESTIMATED"], "joint_ratio_regression"]);
  });
  it("plateau of 20 frames: 16 measured (exactly 80 %), the last frames estimated: measured, green, audit says so", () => {
    const r = run(attempt(36, 20, i => i >= 4, false));
    expect([r.confidence, codes(r), r.audit[0].params.vertex]).toEqual(["GREEN", [], "segmentation_mask"]);
  });
  it("one frame fewer measured than 80 % of the plateau (15 of 20): estimated", () => {
    const r = run(attempt(36, 20, i => i >= 5, false));
    expect([r.confidence, codes(r), r.audit[0].params.vertex]).toEqual(["AMBER", ["HEIGHT_VERTEX_ESTIMATED"], "joint_ratio_regression"]);
  });
});

describe("round 2, F-5: the head checks are made on the frames that gave the number (the steadiest window), not on the walk-in and step-out frames", () => {
  /** 100 frames; the window is the first 55 (cm 170); the other 45 are noisy and never the steadiest window */
  const clip = (/** @type {(i: number) => Record<string, unknown>} */ f) => Array.from({ length: 100 }, (_, i) => frames({ cm: i < 55 ? 170 : 170 + (i % 2 ? 3 : -3), ...f(i) }, 1)[0]);
  it("plateau mostly estimated, the frames outside it measured (88 % of all frames measured): not green", () => {
    const r = run(clip(i => ({ vertexSource: i >= 12 ? "segmentation_mask" : "joint_ratio_regression" })));
    expect([r.confidence, codes(r)]).toEqual(["AMBER", ["HEIGHT_VERTEX_ESTIMATED"]]);
  });
  it("plateau measured, the frames outside it estimated (45 % estimated over all frames): green", () => {
    const r = run(clip(i => ({ vertexSource: i < 55 ? "segmentation_mask" : "joint_ratio_regression" })));
    expect([r.confidence, codes(r)]).toEqual(["GREEN", []]);
  });
  // 88 of 100 frames have the ears and eyes seen, but only 43 of the 55 plateau frames (78 %, under 80 %): only a verdict made on the plateau says "not verified"
  it("ears and eyes seen mostly outside the plateau (88 % of all frames, 78 % of the plateau) do not count", () => {
    expect(codes(run(clip(i => ({ headRoll: i >= 12 ? 2 : null }))))).toEqual(["HEIGHT_HEAD_ROLL_UNVERIFIED"]);
    expect(codes(run(clip(i => ({ eyesSeen: i >= 12 }))))).toEqual(["HEIGHT_EYES_NOT_SEEN"]);
  });
  it("mirror: ears and eyes seen in the plateau and missing outside it (the plateau is what counts): green", () => {
    const r = run(clip(i => ({ headRoll: i < 55 ? 2 : null, eyesSeen: i < 55 })));
    expect([r.confidence, codes(r)]).toEqual(["GREEN", []]);
  });
});

describe("round 2, F-2 through the page: a stored GREEN height from an estimated head top is shown AMBER with its reason; the stored record stays", () => {
  /** @type {any} */ let S;
  beforeAll(() => { S = { lang: "en", athletes: [], results: {}, calib: {} }; });
  const stored = (/** @type {string} */ vertex) => ({ valid: true, value: 170.2, unit: "cm", confidence: "GREEN", method: { code: "METHOD_HEIGHT_TAPE", params: { h: 170.2, distM: 2.5, frames: 30 } }, reasons: [],
    audit: [{ code: "AUDIT_HEIGHT", params: { h: 170.2, distM: 2.5, bodyPx: 630, cmPerPx: 0.27, vertex, spread: 1.2, build: "b" }, valid: true }] });
  /** @param {any} rec */
  const adapt = async rec => {
    const G = { ...(await moduleGlobals()), state: S, t: tEn, X: (/** @type {string} */ k) => `<${k}>` };
    const LL = loadLegacy(G);
    S.results = { "1:height": rec };
    return LL.adaptResult({ id: 1 }, { id: "height", key: "height", m: "ai" });
  };
  it("estimated: band A and the reason in the list; measured: band G", async () => {
    const rec = stored("joint_ratio_regression"), before = JSON.stringify(rec);
    const a = await adapt(rec);
    expect([a.band, a.whys]).toEqual(["A", [renderReason({ code: "HEIGHT_VERTEX_ESTIMATED" }, "en")]]);
    expect(JSON.stringify(rec)).toBe(before);
    expect((await adapt(stored("segmentation_mask"))).band).toBe("G");
  });
  it("the page uses the stored-result view in adaptResult", () => {
    const src = fs.readFileSync(path.resolve(import.meta.dirname, "../ios/iphone-pwa/index.html"), "utf8");
    expect(src).toMatch(/storedHeightView\(/);
  });
});

describe("round 2: wiring checks of the page", () => {
  const src = fs.readFileSync(path.resolve(import.meta.dirname, "../ios/iphone-pwa/index.html"), "utf8");
  it("the scale reference that can be green does not include person", () => {
    const line = src.split("\n").find(l => /const isRung12 =/.test(l)) || "";
    expect(line).not.toContain("person");
    expect(line).toContain("tape");
  });
  it("the mask top is found by the module's maskTopInBand over the search window (the page has no copy of it)", () => {
    expect(src).toMatch(/maskTopInBand\(mask, W, H, cx, halfBand, win\.yStart, win\.yEnd\)/);
    expect(src).not.toMatch(/function maskTopInBand/);
  });
});

describe("round 3, R2-1: the sync batch does not send an old estimated-vertex height as GREEN", () => {
  const stored = (/** @type {string} */ vertex) => ({ valid: true, value: 170.2, unit: "cm", confidence: "GREEN", method: { code: "METHOD_HEIGHT_TAPE", params: { h: 170.2, distM: 2.5, frames: 30 } }, reasons: [],
    audit: [{ code: "AUDIT_HEIGHT", params: { h: 170.2, distM: 2.5, bodyPx: 630, cmPerPx: 0.27, vertex, spread: 1.2, build: "b" }, valid: true }] });
  const sync = async (/** @type {any} */ rec) => {
    const state = { lang: "en", athletes: [], results: { "1:height": rec, "1:sprint_30m": { valid: true, value: 6.1, unit: "s", confidence: "GREEN", method: null, reasons: [], audit: [] } }, calib: {}, deviceId: "d", assessor: "" };
    const LL = loadLegacy({ ...(await moduleGlobals()), state, t: tEn, syncAttemptText, BATTERY_TESTS: [{ key: "height" }, { key: "sprint_30m" }], VDB: { get: async () => null }, idTypeOut: (/** @type {string} */ x) => x, todayISO: () => "2026-12-07", BUILD_INFO: { version: "t" }, logEvent: () => {}, errText: String });
    const batch = await LL.buildSyncBatch([{ id: 1, name: "n", age: 16, gender: "M", consent: { v: 1, at: NOW, signer: "s", rel: "self", minor: false, items: {}, sigKey: "k" } }]);
    return Object.fromEntries(batch.results.map((/** @type {any} */ r) => [r.test_key, r.attempts[0]]));
  };
  it("estimated: AMBER with the reason; measured: GREEN; another test: untouched", async () => {
    const a = await sync(stored("joint_ratio_regression"));
    expect([a.height.confidence, a.height.reasons.map((/** @type {any} */ r) => r.code), a.sprint_30m.confidence]).toEqual(["AMBER", ["HEIGHT_VERTEX_ESTIMATED"], "GREEN"]);
    expect((await sync(stored("segmentation_mask"))).height.confidence).toBe("GREEN");
  });
});
