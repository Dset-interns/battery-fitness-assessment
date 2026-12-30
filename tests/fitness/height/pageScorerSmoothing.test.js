// Height and the landmark smoother (owner decision 11 Dec: Height only). Two questions, answered with the page's own
// scorer (computeAttemptResult) on synthetic frames:
//   1. a real change of height (a stand that steps up by several cm) still shows through the smoother and the
// measured value follows it;
//   2. a steady stand gives the same value and the same band, within a stated tolerance, with and without smoothing
// (the spread rule HEIGHT_GREEN_SPREAD_CM).
// The reading of a frame is a linear function of the head landmark's height in the frame (cm = base + dy * frame
// height * cm per pixel), the same relation the page uses
// (pixels times CM_PER_PX); the mask, the reference and the posture checks are the fixtures of
// tests/fitness/height/pageScorerHeadTop.test.js. Synthetic data only.
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";
import { newSmoother, smoothLandmarks } from "@src/vision/landmarkSmoother.js";
import { HEIGHT_GREEN_SPREAD_CM } from "@src/scoring/bands.js";

const NOW = 1_800_000_000_000,
  ATH = { id: 1, age: 16, gender: "M" },
  TEST = { key: "height", number: 1, attempts: 1, unit: "cm", mode: "AI" };
const FRAME_H_PX = 640,
  CM_PER_PX = 0.25,
  BASE_CM = 170,
  FPS = 30;
/**
 * Tolerance stated for question 2: the value with and without smoothing differ by at most this many cm on a steady
 * stand (the page rounds to 0.1 cm).
 */
const VALUE_TOLERANCE_CM = 0.3;
/** @type {ReturnType<typeof loadLegacy>} */ let L;
beforeAll(async () => {
  L = loadLegacy({
    ...(await moduleGlobals()),
    t: tEn,
    BUILD_ID: "test-build",
    Date: { now: () => NOW },
    state: { lang: "en", athletes: [], results: {}, calib: {} },
  });
});

const noise = (/** @type {number} */ k) => Math.sin(k * 12.9898) * 0.5 + Math.sin(k * 78.233) * 0.5; // repeatable, -1 to 1
const body = (/** @type {number} */ headDy) =>
  Array.from({ length: 33 }, (_, i) => ({ x: 0.5, y: 0.1 + i * 0.02 + (i === 0 ? headDy : 0), z: 0, visibility: 0.9 }));
const cmOf = (/** @type {number} */ headDy) => BASE_CM + headDy * FRAME_H_PX * CM_PER_PX;
/** @param {number[]} dys head offsets per frame (fraction of the frame) @param {boolean} smooth */
function readings(dys, smooth) {
  const st = newSmoother(smooth ? "height" : "no_such_test"); // an unlisted test is read raw: the same code path with the filter out
  return dys.map((dy, k) => cmOf(smoothLandmarks(st, body(dy), (k * 1000) / FPS)[0].y - 0.1));
}
/** @param {number[]} cms */
const result = cms =>
  L.computeAttemptResult(
    TEST,
    ATH,
    cms.map((cm, i) => ({
      postureOk: true,
      t: i * 33,
      cm,
      headRoll: 2,
      estDistM: 2.5,
      cmPerPx: CM_PER_PX,
      bodyPx: 680,
      calibMethod: "a4",
      vertexSource: "segmentation_mask",
      vertexY: 300,
      vertexEstimateY: 300,
      eyesSeen: true,
      scaleSource: "marker",
      offWallCm: 4,
      postureVerified: true,
    })),
    FPS,
    null,
    {},
  );
const spreadOf = (/** @type {number[]} */ a) => Math.max(...a) - Math.min(...a);

describe("a real change of height shows through the smoother", () => {
  const stepCm = 5,
    stepDy = stepCm / (FRAME_H_PX * CM_PER_PX); // the head rises by 5 cm at frame 60
  const dys = Array.from({ length: 150 }, (_, k) => (k < 60 ? 0 : stepDy) + noise(k) * 0.0015);
  it("the smoothed reading is within 0.5 cm of the new height ten frames after the step, and within 0.3 cm at the end", () => {
    const sm = readings(dys, true);
    expect(Math.abs(sm[70] - (BASE_CM + stepCm))).toBeLessThan(0.5);
    expect(Math.abs(sm[149] - (BASE_CM + stepCm))).toBeLessThan(0.3);
  });
  it("the measured value of a clip at the new height is the new height, and a clip at the old height is the old one", () => {
    const after = readings(
        dys.slice(60).map(d => d),
        true,
      ),
      before = readings(
        dys
          .slice(0, 60)
          .map(() => 0)
          .map((d, k) => d + noise(k) * 0.0015),
        true,
      );
    expect(Math.abs(/** @type {number} */ (result(after).value) - (BASE_CM + stepCm))).toBeLessThan(
      VALUE_TOLERANCE_CM + 0.5,
    );
    expect(Math.abs(/** @type {number} */ (result(before).value) - BASE_CM)).toBeLessThan(VALUE_TOLERANCE_CM);
  });
});

describe("a steady stand: the same value and the same band with and without smoothing", () => {
  for (const noiseCm of [0.2, 0.4, 0.6]) {
    it(`noise of +-${noiseCm} cm: value within ${VALUE_TOLERANCE_CM} cm, same band`, () => {
      const dys = Array.from({ length: 90 }, (_, k) => (noise(k) * noiseCm) / (FRAME_H_PX * CM_PER_PX));
      const raw = readings(dys, false),
        sm = readings(dys, true);
      const a = result(raw),
        b = result(sm);
      expect(spreadOf(raw)).toBeLessThan(HEIGHT_GREEN_SPREAD_CM); // these stands are inside the green spread on raw landmarks, so "same band" is "still green"
      expect(Math.abs(/** @type {number} */ (a.value) - /** @type {number} */ (b.value))).toBeLessThanOrEqual(
        VALUE_TOLERANCE_CM,
      );
      expect(b.confidence).toBe(a.confidence);
    });
  }
  it("the smoothed series never has MORE spread than the raw one on a steady stand", () => {
    const dys = Array.from({ length: 90 }, (_, k) => (noise(k) * 0.5) / (FRAME_H_PX * CM_PER_PX));
    expect(spreadOf(readings(dys, true).slice(15))).toBeLessThanOrEqual(spreadOf(readings(dys, false).slice(15)));
  });
});
