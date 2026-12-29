// 30 m run: the time from the first movement to the finish line, read from the movement in the picture.
import { sprPrelude } from "../shared/motionTiming.js";
import { refineFinish } from "../shared/runFinish.js";

/** @typedef {import("../../shared/types.js").MotionFrame} MotionFrame */
/** @typedef {import("../../shared/types.js").TrackLines} TrackLines */
/** @typedef {import("../../shared/types.js").StartFinishLines} StartFinishLines */
/** @typedef {import("../shared/motionTiming.js").AnalysisError} AnalysisError */
/** @typedef {import("../shared/motionTiming.js").SprintAnalysis} SprintAnalysis */

// fr: [{t (ms), e, n, cx (0..1 or null), gm}], L: {startX, finishX} as fractions of the frame width
/**
 * 30 m sprint: first movement to the finish line.
 * @param {MotionFrame[]} fr
 * @param {TrackLines|null|undefined} lines
 * @returns {SprintAnalysis|AnalysisError}
 */
export function sprintAnalyze(fr, lines) {
  const P = sprPrelude(fr, lines);
  if (P.err) return P;
  const L = /** @type {StartFinishLines} */ (lines); // sprPrelude has checked that both lines are there
  const { dir, frameMs, shake, hi, i0, s0, c } = P;
  let i1 = -1;
  let prev = -1;
  for (let i = s0; i < fr.length - 1; i++) {
    const ci = c(i);
    if (ci == null) continue;
    if (prev < 0) {
      if ((ci - L.finishX) * dir >= 0) return { err: "nofinish", frameMs, shake };
      prev = i;
      continue;
    }
    if ((ci - L.finishX) * dir >= 0) {
      i1 = i;
      break;
    }
    prev = i;
  }
  if (i1 < 0) return { err: "nofinish", frameMs, shake, s0, i0 };
  const cp = /** @type {number} */ (c(prev));
  const ci = /** @type {number} */ (c(i1));
  const frac = Math.min(1, Math.max(0, (L.finishX - cp) / (ci - cp || 1e-9)));
  const motionFinishT = fr[prev].t + frac * (fr[i1].t - fr[prev].t);
  const startT = fr[s0].t;
  const R = refineFinish(fr, L.finishX, dir, motionFinishT);
  const finishT = R.finishT; // the torso crossing, when the pose was read there (C48)
  let gaps = 0;
  for (let i = s0; i <= i1; i++) if (fr[i].n < 4) gaps++;
  let peak = 0;
  for (let i = i0; i < Math.min(fr.length, i0 + 30); i++) peak = Math.max(peak, fr[i].e);
  return {
    startT,
    finishT,
    time: (finishT - startT) / 1000,
    frameMs,
    gaps,
    shake,
    ratio: peak / hi,
    s0,
    i0,
    i1,
    finishSource: R.source,
    finishReason: R.reason,
    finishDeltaMs: R.deltaMs,
    poseFrames: R.poseFrames,
    motionFinishT,
  };
}
