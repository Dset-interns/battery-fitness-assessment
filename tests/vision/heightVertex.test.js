// KHOJ Test 1 (Height): "To measure the perpendicular distance from the feet to the vertex." and "The ruler of the
// stadiometer will be
// lowered until it touches the vertex of the head". The vertex is the top of the head: it is MEASURED (the person
// mask) or ESTIMATED (body
// proportions), and an estimate is never green. The pieces are pure; synthetic numbers only.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  VERTEX_SEARCH_CROWN_MULT,
  VERTEX_DISAGREE_MAX_CM,
  VERTEX_MASK_MIN_SHARE,
  HEAD_LANDMARK_MIN_SHARE,
  vertexSearchWindow,
  selectVertex,
  vertexVerdict,
  headVerdict,
  maskTopInBand,
  storedHeightView,
} from "@src/vision/heightVertex.js";

/** @param {Partial<{vertexSource: string, vertexY: number, vertexEstimateY: number, cmPerPx: number}>} [o] */
const mf = (o = {}) => ({ vertexSource: "segmentation_mask", vertexY: 300, vertexEstimateY: 300, cmPerPx: 0.25, ...o });
const est = () => ({ vertexSource: "joint_ratio_regression", vertexY: 300, vertexEstimateY: 300, cmPerPx: 0.25 });

describe('KHOJ Test 1: "touches the vertex of the head" - choosing the head top', () => {
  it("the mask top is used when the mask finds one, however far it is from the body-proportion estimate (no silent clamp)", () => {
    // the estimate is 60 px above the eyes; the mask top is 100 px above them (a 67 % difference, well outside the
    // old +-10 % clamp)
    const r = selectVertex({ eyeY: 500, crownOffsetPx: 60, maskTopY: 400 });
    expect(r).toEqual({ vertexY: 400, vertexSource: "segmentation_mask", estimateY: 440 });
    // and a mask top BELOW the estimate (a clipped or flattened mask) is not dropped either
    expect(selectVertex({ eyeY: 500, crownOffsetPx: 60, maskTopY: 470 })).toEqual({
      vertexY: 470,
      vertexSource: "segmentation_mask",
      estimateY: 440,
    });
  });
  it("with no mask top the estimate is used and it is named as one", () => {
    expect(selectVertex({ eyeY: 500, crownOffsetPx: 60, maskTopY: null })).toEqual({
      vertexY: 440,
      vertexSource: "joint_ratio_regression",
      estimateY: 440,
    });
    expect(selectVertex({ eyeY: 500, crownOffsetPx: 60, maskTopY: NaN }).vertexSource).toBe("joint_ratio_regression");
  });
  it("the estimate cannot go above the picture", () => {
    expect(selectVertex({ eyeY: 30, crownOffsetPx: 60, maskTopY: null }).vertexY).toBe(0);
  });
  it("the mask is searched over a window of the named size above the eyes, not a +-10 % band around the estimate", () => {
    expect(VERTEX_SEARCH_CROWN_MULT).toBeGreaterThanOrEqual(1.5);
    expect(vertexSearchWindow(500, 60)).toEqual({ yStart: 500 - VERTEX_SEARCH_CROWN_MULT * 60, yEnd: 500 });
    expect(vertexSearchWindow(50, 60).yStart).toBe(0);
  });
});

describe("the verdict on the head top over the frames of an attempt", () => {
  it("every frame measured from the mask and agreeing with the estimate: measured, no disagreement", () => {
    const v = vertexVerdict(Array.from({ length: 10 }, () => mf()));
    expect(v).toMatchObject({
      source: "segmentation_mask",
      estimated: false,
      maskShare: 1,
      disagreeCm: 0,
      disagrees: false,
    });
  });
  it("a head top estimated from body proportions is flagged: it can never be green", () => {
    const v = vertexVerdict(Array.from({ length: 10 }, est));
    expect(v).toMatchObject({
      source: "joint_ratio_regression",
      estimated: true,
      maskShare: 0,
      disagreeCm: null,
      disagrees: false,
    });
  });
  it("the share of mask frames needed is VERTEX_MASK_MIN_SHARE: on the share is measured, a frame under it is estimated", () => {
    const n = 10,
      k = Math.round(VERTEX_MASK_MIN_SHARE * n);
    const on = [...Array.from({ length: k }, () => mf()), ...Array.from({ length: n - k }, est)];
    const under = [...Array.from({ length: k - 1 }, () => mf()), ...Array.from({ length: n - k + 1 }, est)];
    expect(vertexVerdict(on).estimated).toBe(false);
    expect(vertexVerdict(under).estimated).toBe(true);
    expect(vertexVerdict(under).source).toBe("joint_ratio_regression");
  });
  it("a frame that cannot show the mask AND the estimate (a number missing) counts as estimated: fail closed", () => {
    const noEst = { vertexSource: "segmentation_mask", vertexY: 300, cmPerPx: 0.25 };
    expect(vertexVerdict(Array.from({ length: 10 }, () => noEst)).estimated).toBe(true);
    expect(vertexVerdict([]).estimated).toBe(true);
  });
  it("the mask and the estimate disagree when the median gap, in cm, is over VERTEX_DISAGREE_MAX_CM", () => {
    const px = (/** @type {number} */ cm) => cm / 0.25;
    const at = (/** @type {number} */ cm) => Array.from({ length: 10 }, () => mf({ vertexEstimateY: 300 + px(cm) }));
    expect(vertexVerdict(at(VERTEX_DISAGREE_MAX_CM)).disagrees).toBe(false);
    const past = vertexVerdict(at(VERTEX_DISAGREE_MAX_CM + 0.5));
    expect(past.disagrees).toBe(true);
    expect(past.disagreeCm).toBeCloseTo(VERTEX_DISAGREE_MAX_CM + 0.5, 6);
    // the gap is the same whichever side the mask is on
    expect(vertexVerdict(Array.from({ length: 10 }, () => mf({ vertexEstimateY: 300 - px(5) }))).disagrees).toBe(true);
  });
  it("property: with no frame measured from the mask, the head top is always estimated and never green-eligible", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            vertexY: fc.double({ min: 0, max: 600, noNaN: true }),
            vertexEstimateY: fc.double({ min: 0, max: 600, noNaN: true }),
            cmPerPx: fc.double({ min: 0.05, max: 1, noNaN: true }),
          }),
          { maxLength: 40 },
        ),
        frames => {
          const v = vertexVerdict(frames.map(f => ({ vertexSource: "joint_ratio_regression", ...f })));
          return v.estimated === true && v.disagreeCm === null && v.disagrees === false;
        },
      ),
    );
  });
  it("property: a larger cm per pixel never lowers the disagreement", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 200, noNaN: true }),
        fc.double({ min: 0.05, max: 1, noNaN: true }),
        fc.double({ min: 1, max: 4, noNaN: true }),
        (gapPx, c, k) => {
          const a = vertexVerdict(Array.from({ length: 5 }, () => mf({ vertexEstimateY: 300 + gapPx, cmPerPx: c })));
          const b = vertexVerdict(
            Array.from({ length: 5 }, () => mf({ vertexEstimateY: 300 + gapPx, cmPerPx: c * k })),
          );
          return /** @type {number} */ (b.disagreeCm) >= /** @type {number} */ (a.disagreeCm) - 1e-9;
        },
      ),
    );
  });
});

describe("the head landmarks behind the roll and the vertex: a check that cannot be done is never passed silently", () => {
  it("the median roll of the frames that have one", () => {
    const h = headVerdict([2, 4, 6, 8, 3].map(r => ({ headRoll: r, eyesSeen: true })));
    expect(h).toMatchObject({ roll: 4, rollKnown: true, eyesSeen: true });
  });
  it("ears not seen (roll null) in more than the allowed share of frames: the roll is unknown, not 0", () => {
    const k = Math.round(HEAD_LANDMARK_MIN_SHARE * 10);
    const on = headVerdict([
      ...Array.from({ length: k }, () => ({ headRoll: 2, eyesSeen: true })),
      ...Array.from({ length: 10 - k }, () => ({ headRoll: null, eyesSeen: true })),
    ]);
    const under = headVerdict([
      ...Array.from({ length: k - 1 }, () => ({ headRoll: 2, eyesSeen: true })),
      ...Array.from({ length: 11 - k }, () => ({ headRoll: null, eyesSeen: true })),
    ]);
    expect(on.rollKnown).toBe(true);
    expect(under.rollKnown).toBe(false);
    expect(headVerdict([{ headRoll: null }]).roll).toBeNull();
    expect(headVerdict([]).rollKnown).toBe(false);
  });
  it("eyes not seen (the nose stood in for them) in more than the allowed share of frames: flagged", () => {
    const k = Math.round(HEAD_LANDMARK_MIN_SHARE * 10);
    const f = (/** @type {number} */ seen) => [
      ...Array.from({ length: seen }, () => ({ headRoll: 2, eyesSeen: true })),
      ...Array.from({ length: 10 - seen }, () => ({ headRoll: 2, eyesSeen: false })),
    ];
    expect(headVerdict(f(k)).eyesSeen).toBe(true);
    expect(headVerdict(f(k - 1)).eyesSeen).toBe(false);
  });
});

describe("round 2, F-6: a frame that does not say the eyes were seen is not counted as seen (fail closed)", () => {
  it("no eyesSeen field at all: not seen; only an explicit true counts", () => {
    expect(headVerdict(Array.from({ length: 10 }, () => ({ headRoll: 2 }))).eyesSeen).toBe(false);
    expect(headVerdict(Array.from({ length: 10 }, () => ({ headRoll: 2, eyesSeen: true }))).eyesSeen).toBe(true);
    expect(headVerdict(Array.from({ length: 10 }, () => ({ headRoll: 2, eyesSeen: false }))).eyesSeen).toBe(false);
  });
});

describe("round 2, F-3: maskTopInBand finds the top of the head on the person mask (synthetic mask)", () => {
  // The picture is 100 x 200; the mask is half that size (50 x 100). A head-and-body blob: columns 20..29 of the mask
  // (picture x 40..59), from mask row 30 (picture y 60) down.
  const W = 100,
    H = 200,
    MW = 50,
    MH = 100,
    THR = 0.5;
  /** @param {(r: number, c: number) => number} f */
  const mk = f => {
    const data = new Float32Array(MW * MH);
    for (let r = 0; r < MH; r++) for (let c = 0; c < MW; c++) data[r * MW + c] = f(r, c);
    return { w: MW, h: MH, data, thr: THR };
  };
  const blob = mk((r, c) => (r >= 30 && c >= 20 && c <= 29 ? 1 : 0));
  it("returns the picture row of the first mask row with enough hits inside the band and the window", () => {
    expect(maskTopInBand(blob, W, H, 50, 10, 20, 100)).toBe(60);
    expect(maskTopInBand(blob, W, H, 50, 10, 0, 100)).toBe(60);
  });
  it("nothing in the window above the top of the head: null (the caller then has an estimate and says so)", () => {
    expect(maskTopInBand(blob, W, H, 50, 10, 0, 58)).toBeNull();
  });
  it("a window that starts below the real top returns its own first row (the mask continues above it: the gap then shows as a disagreement)", () => {
    expect(maskTopInBand(blob, W, H, 50, 10, 80, 150)).toBe(80);
  });
  it("a band that does not cover the head finds nothing", () => {
    expect(maskTopInBand(blob, W, H, 10, 5, 0, 190)).toBeNull();
  });
  it("a lone speck is not a head: fewer hits than minHits (2) in the band", () => {
    const speck = mk((r, c) => (r === 10 && c === 25 ? 1 : 0));
    expect(maskTopInBand(speck, W, H, 50, 10, 0, 190)).toBeNull();
    const two = mk((r, c) => (r === 10 && (c === 25 || c === 26) ? 1 : 0));
    expect(maskTopInBand(two, W, H, 50, 10, 0, 190)).toBe(20);
  });
  it("values at or under the mask threshold are not the person", () => {
    const faint = mk((r, c) => (r >= 30 && c >= 20 && c <= 29 ? THR : 0));
    expect(maskTopInBand(faint, W, H, 50, 10, 0, 190)).toBeNull();
  });
  it("no mask, no answer", () => {
    expect(maskTopInBand(null, W, H, 50, 10, 0, 100)).toBeNull();
  });
  it("with the window of vertexSearchWindow: the top is found when it is within VERTEX_SEARCH_CROWN_MULT crown offsets above the eyes, not when it is further", () => {
    // eyes at picture row 100, crown offset 20 px: window 100 - 2 x 20 = 60 to 100
    const w = vertexSearchWindow(100, 20);
    expect(maskTopInBand(blob, W, H, 50, 10, w.yStart, w.yEnd)).toBe(60);
    const far = mk((r, c) => (r >= 20 && c >= 20 && c <= 29 ? 1 : 0)); // top at picture row 40, outside the window
    expect(maskTopInBand(far, W, H, 50, 10, w.yStart, w.yEnd)).toBe(w.yStart); // the mask runs on above the window: its first row is the window's
  });
});

describe("round 2, F-2: a stored GREEN height made from an estimated or unknown head top is shown as AMBER, the stored copy is not changed", () => {
  const stored = (/** @type {string|null} */ vertex, confidence = "GREEN") => ({
    valid: true,
    value: 170.2,
    unit: "cm",
    confidence,
    method: { code: "METHOD_HEIGHT_TAPE", params: { h: 170.2, distM: 2.5, frames: 30 } },
    reasons: confidence === "GREEN" ? [] : [{ code: "HEIGHT_SPREAD", params: { spread: 4, maxCm: 3.5 } }],
    audit:
      vertex === null
        ? []
        : [
            {
              code: "AUDIT_HEIGHT",
              params: { h: 170.2, distM: 2.5, bodyPx: 630, cmPerPx: 0.27, vertex, spread: 1.2, build: "b" },
              valid: true,
            },
          ],
  });
  it("estimated vertex source: AMBER with HEIGHT_VERTEX_ESTIMATED", () => {
    const v = storedHeightView(stored("joint_ratio_regression"));
    expect([v.confidence, v.reasons.map((/** @type {any} */ r) => r.code)]).toEqual([
      "AMBER",
      ["HEIGHT_VERTEX_ESTIMATED"],
    ]);
    expect(v.value).toBe(170.2);
  });
  it("no vertex source in the record (no audit line, an unknown name): the same, fail closed", () => {
    expect(storedHeightView(stored(null)).confidence).toBe("AMBER");
    expect(storedHeightView(stored("mask")).confidence).toBe("AMBER");
  });
  it("a vertex measured from the mask stays as stored (the very same object)", () => {
    const r = stored("segmentation_mask");
    expect(storedHeightView(r)).toBe(r);
  });
  it("an amber or rejected record is not touched", () => {
    const a = stored("joint_ratio_regression", "AMBER");
    expect(storedHeightView(a)).toBe(a);
    const x = { ...stored(null), valid: false, value: null, confidence: "RED" };
    expect(storedHeightView(x)).toBe(x);
  });
  it("never writes to the stored record", () => {
    const r = stored("joint_ratio_regression");
    const before = JSON.stringify(r);
    storedHeightView(r);
    expect(JSON.stringify(r)).toBe(before);
  });
});
