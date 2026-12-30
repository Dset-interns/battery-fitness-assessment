// The page's per-frame evaluator of Sit and Reach (evalSitReach): from synthetic landmarks (a drawn stick figure, no
// footage of a person) it must
// hand the scorer one reading per KHOJ Test 3 rule check, and `null` (not a made-up number) for a check whose
// landmarks were not seen.
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";

const W = 720,
  H = 1280;
/** @type {ReturnType<typeof loadLegacy>} */
let L;
beforeAll(async () => {
  L = loadLegacy({
    ...(await moduleGlobals()),
    t: tEn,
    state: { lang: "en", boxZeroCm: 23, calib: {}, athletes: [], results: {} },
  });
});

/**
 * A seated athlete facing right, legs flat along the floor, left side towards the camera. `seen` raises the
 * visibility of the named landmarks;
 * every other landmark of the far (right) side is barely visible, as it is behind the near leg.
 * @param {number[]} [seen]
 */
function stick(seen = []) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  /** @param {number} i @param {number} x @param {number} y */
  const at = (i, x, y) => {
    lm[i] = { x, y, visibility: 0.9 };
  };
  at(11, 0.2, 0.4);
  at(23, 0.2, 0.6);
  at(25, 0.45, 0.6);
  at(27, 0.7, 0.6); // shoulder, hip, knee, ankle (near side)
  at(29, 0.69, 0.62);
  at(31, 0.7, 0.52); // heel; toe straight above it: the foot upright
  at(15, 0.75, 0.5);
  at(19, 0.8, 0.5);
  at(17, 0.77, 0.51);
  at(21, 0.77, 0.51); // near wrist, index, little finger, thumb (palm down: same height)
  for (const i of [12, 14, 16, 24, 26, 28, 30, 32, 20, 18, 22]) lm[i] = { x: 0.5, y: 0.5, visibility: 0.2 };
  for (const i of seen) lm[i].visibility = 0.9;
  return lm;
}
const TAPE = { cmPerPx: 0.25, method: "tape" };
/** @param {ReturnType<typeof stick>} lm */
const frame = lm => L.evalSitReach(lm, null, W, H, TAPE, { id: 1 });

describe("evalSitReach hands the scorer one reading per rule check", () => {
  it("the foot standing upright reads about 86 degrees above the floor (toes pointing upwards)", () => {
    const f = frame(stick());
    expect(f.postureOk).toBe(true);
    expect(f.footElevationDeg).toBeGreaterThan(80);
    expect(f.footElevationDeg).toBeLessThanOrEqual(90);
  });
  it("a heel or toe not seen gives null, not a number taken from the ankle", () => {
    const lm = stick();
    lm[31].visibility = 0.2;
    expect(frame(lm).footElevationDeg).toBeNull();
    expect(frame(lm).heelLineSeen).toBe(false);
  });
  it("the second heel not seen gives no heel gap; seen, a gap in cm", () => {
    expect(frame(stick()).heelGapCm).toBeNull();
    const lm = stick([30]);
    lm[30] = { x: 0.69 + 0.05, y: 0.62, visibility: 0.9 };
    expect(frame(lm).heelGapCm).toBeCloseTo(0.05 * W * 0.25, 3);
  });
  it("the far knee not seen: otherKneeSeen false (it used to count as straight silently)", () => {
    expect(frame(stick()).otherKneeSeen).toBe(false);
    const lm = stick([24, 26, 28]);
    expect(frame(lm).otherKneeSeen).toBe(true);
  });
  it("both wrists not seen: handAsymmetryCm null; both seen: a number (0 is a reading)", () => {
    expect(frame(stick()).handAsymmetryCm).toBeNull();
    const lm = stick([16]);
    lm[16] = { x: 0.75, y: 0.5, visibility: 0.9 };
    expect(frame(lm).handAsymmetryCm).toBeCloseTo(0, 6);
  });
  it("the two index fingertips: null when the far one is not seen, else their distance along the leg in cm", () => {
    expect(frame(stick()).fingertipOffsetCm).toBeNull();
    const lm = stick([20]);
    lm[20] = { x: 0.79, y: 0.5, visibility: 0.9 };
    expect(frame(lm).fingertipOffsetCm).toBeCloseTo(0.01 * W * 0.25, 3);
  });
  it("palm down (thumb and little finger at one height) reads about 0; the hand on its edge reads high; not seen is null", () => {
    expect(frame(stick()).palmTiltRatio).toBeCloseTo(0, 6);
    const edge = stick();
    edge[21] = { x: 0.77, y: 0.45, visibility: 0.9 };
    expect(frame(edge).palmTiltRatio).toBeGreaterThan(0.3);
    const hidden = stick();
    hidden[21].visibility = 0.2;
    expect(frame(hidden).palmTiltRatio).toBeNull();
  });
  it("works the same with the athlete facing left and the other side to the camera", () => {
    const lm = stick();
    const mirror = lm.map(p => ({ ...p, x: 1 - p.x }));
    // swap left and right landmark ids so the right side is the near one
    const swapped = mirror.map(
      (_, i) => mirror[i % 2 === 1 && i >= 11 && i <= 32 ? i + 1 : i >= 11 && i <= 32 && i % 2 === 0 ? i - 1 : i],
    );
    const f = frame(swapped);
    expect(f.postureOk).toBe(true);
    expect(f.footElevationDeg).toBeGreaterThan(80);
  });
});
