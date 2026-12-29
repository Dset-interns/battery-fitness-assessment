// Synthetic Sit and Reach frames (no footage of a person): the per-frame numbers evalSitReach would give, built by
// hand.
// A frame carries the reach (cm past the toes), the knee and trunk angles and, for each rule check of KHOJ Test 3,
// the reading of that check
// or null when it could not be read (a landmark not seen). `good()` is an attempt in which every check was read and
// was fine.

/** @typedef {{t: number, reachCm: number}} Pt */

/**
 * Time in ms of frame i at `fps`.
 * @param {number} i @param {number} fps
 */
export const timeAt = (i, fps) => Math.round((i * 1000) / fps);

/**
 * A slow forward reach from -17 cm to `peak` over `rampSec`, then a steady hold.
 * @param {number} peak @param {number} [rampSec]
 * @returns {(s: number) => number}
 */
export const slowReach =
  (peak, rampSec = 3) =>
  s => {
    if (s >= rampSec) return peak + 0.2 * Math.sin(s * 5);
    const x = s / rampSec;
    return -17 + (peak + 17) * (x * x * (3 - 2 * x));
  };

/**
 * Frames of one attempt. Every check reading defaults to a good one; pass `null` for "could not be read", or a number
 * to break the rule.
 * @param {{
 *   reach?: (s: number) => number, fps?: number, seconds?: number,
 *   knee?: number|((frameIndex: number) => number), asym?: number|null, tipOffset?: number|null, palm?: number|null,
 * foot?: number|null, heelGap?: number|null,
 *   otherKnee?: boolean, heelLine?: boolean, heelOffset?: number
 * }} [o]
 */
export function good({
  reach = slowReach(10),
  fps = 30,
  seconds = 8,
  knee = 175,
  asym = 1,
  tipOffset = 1,
  palm = 0.05,
  foot = 80,
  heelGap = 12,
  otherKnee = true,
  heelLine = true,
  heelOffset = 0,
} = {}) {
  const n = Math.round(seconds * fps);
  return Array.from({ length: n }, (_, i) => {
    const s = i / fps;
    return {
      postureOk: true,
      t: timeAt(i, fps),
      reachCm: reach(s),
      kneeDeg: typeof knee === "function" ? knee(i) : knee,
      trunkDeg: 50,
      handLegRatio: 0.9,
      kneeUp: false,
      handAsymmetryCm: asym,
      fingertipOffsetCm: tipOffset,
      palmTiltRatio: palm,
      footElevationDeg: foot,
      heelGapCm: heelGap,
      otherKneeSeen: otherKnee,
      heelLineSeen: heelLine,
      heelOffsetCm: heelOffset,
      scaleMode: "Rung 1/2 Ruler",
    };
  });
}

/**
 * A reach that goes up to `peak` and bounces `cycles` times (down by `depth`, up again) every `periodSec`, then
 * settles and holds.
 * @param {{peak?: number, depth?: number, periodSec?: number, cycles?: number, startSec?: number}} [o]
 * @returns {(s: number) => number}
 */
export const bouncingReach =
  ({ peak = 10, depth = 7, periodSec = 0.8, cycles = 3, startSec = 2 } = {}) =>
  s => {
    if (s < startSec) {
      const x = s / startSec;
      return -17 + (peak + 17) * (x * x * (3 - 2 * x));
    }
    const u = s - startSec,
      end = cycles * periodSec;
    if (u >= end) return peak;
    return peak - (depth / 2) * (1 - Math.cos((2 * Math.PI * u) / periodSec));
  };

/**
 * A sudden lunge: -17 cm, then `peak` reached in `lungeSec`, then a hold.
 * @param {number} peak @param {number} lungeSec @param {number} [startSec]
 * @returns {(s: number) => number}
 */
export const lungeReach =
  (peak, lungeSec, startSec = 1.5) =>
  s => {
    if (s < startSec) return -17;
    if (s < startSec + lungeSec) return -17 + ((s - startSec) / lungeSec) * (peak + 17);
    return peak;
  };

/**
 * The readings of the KHOJ Test 3 rule checks when every one of them was read and was fine. For hand-made frames that
 * only describe the reach
 * and the knees: spread it into the frame so that the checks the test is not about do not cap the result at amber.
 */
export const CHECKS_READ = Object.freeze({
  fingertipOffsetCm: 1,
  palmTiltRatio: 0.05,
  footElevationDeg: 80,
  heelGapCm: 12,
  otherKneeSeen: true,
  heelLineSeen: true,
});
