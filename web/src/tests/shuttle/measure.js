// 4 x 10 m shuttle run: the turns and the time, read from the movement in the picture.
import { sprPrelude } from "../shared/motionTiming.js";
import { refineFinish } from "../shared/runFinish.js";

/** @typedef {import("../../shared/types.js").MotionFrame} MotionFrame */
/** @typedef {import("../../shared/types.js").TrackLines} TrackLines */
/** @typedef {import("../../shared/types.js").StartFinishLines} StartFinishLines */
/** @typedef {import("../shared/motionTiming.js").AnalysisError} AnalysisError */
/** @typedef {import("../shared/motionTiming.js").ShuttleAnalysis} ShuttleAnalysis */

// 4 x 10 m shuttle: start line (startX) and far line (finishX). Out, back, out, back over the start line (KHOJ
// Test 8). p = 0 at the start line and 1 at the far line. The athlete is followed by the motion centre. The course
// is covered four times; the clock stops when the torso crosses the start line on the last run.
//
// Result: `time` (first movement to that crossing) and `legs`, the four runs. A leg ends at the athlete's turn:
// the middle of the time spent within VERTEX_BAND of the end of the course (the reversal instant); the last leg
// ends at the crossing of the start line. So the four legs add up to `time` exactly. `splits` is the same as
// running times since the start.
/**
 * Share of the course length around the extreme of a turn that counts as "at the line end" when the turn time
 * is read (own design: 3% of 10 m is 30 cm).
 */
const VERTEX_BAND = 0.03;

/** @param {Array<{t: number, p: number}>} pts @param {number} sign @returns {number} */
const vertexTime = (pts, sign) => {
  const best = Math.max(...pts.map(q => sign * q.p));
  const near = pts.filter(q => sign * q.p >= best - VERTEX_BAND);
  return (near[0].t + near[near.length - 1].t) / 2;
};

/**
 * @param {MotionFrame[]} fr
 * @param {TrackLines|null|undefined} lines
 * @returns {ShuttleAnalysis|AnalysisError}
 */
export function shuttleAnalyze(fr, lines) {
  const P = sprPrelude(fr, lines);
  if (P.err) return P;
  const L = /** @type {StartFinishLines} */ (lines); // sprPrelude has checked that both lines are there
  const { frameMs, shake, hi, i0, s0, c } = P;
  const span = L.finishX - L.startX;
  let phase = 0;
  let prevP = null;
  let prevT = null;
  let finishT = null;
  /** @type {Array<{t: number, p: number}>} */ let turn = [];
  const marks = []; // times of the turns: far line, start line, far line
  for (let i = s0; i < fr.length - 1 && finishT == null; i++) {
    const ci = c(i);
    if (ci == null) continue;
    const p = (ci - L.startX) / span;
    const t = fr[i].t;
    const here = { t, p };
    if (phase === 0 && p >= 0.88) {
      phase = 1;
      turn = [here];
    } else if (phase === 1) {
      if (p <= 0.7) {
        phase = 2;
        marks.push(vertexTime(turn, 1));
      } else turn.push(here);
    } else if (phase === 2 && p <= 0.15) {
      phase = 3;
      turn = [here];
    } else if (phase === 3) {
      if (p >= 0.3) {
        phase = 4;
        marks.push(vertexTime(turn, -1));
      } else turn.push(here);
    } else if (phase === 4 && p >= 0.88) {
      phase = 5;
      turn = [here];
    } else if (phase === 5) {
      if (p <= 0.7) {
        phase = 6;
        marks.push(vertexTime(turn, 1));
      } else turn.push(here);
    } else if (phase === 6 && p <= 0 && prevP != null) {
      const f = Math.min(1, Math.max(0, (0 - prevP) / (p - prevP || -1e-9)));
      const pT = /** @type {number} */ (prevT); // set together with prevP, which is not null here
      finishT = pT + f * (t - pT);
      phase = 7;
    }
    prevP = p;
    prevT = t;
  }
  if (finishT == null) return { err: "turns", frameMs, shake, lengths: [0, 1, 1, 2, 2, 3, 3, 4][phase] };
  const startT = fr[s0].t;
  let peak = 0;
  for (let i = i0; i < Math.min(fr.length, i0 + 30); i++) peak = Math.max(peak, fr[i].e);
  // The clock stops when the torso crosses the start line on the last run: the pose refines that one crossing, as
  // in the 30 m run.
  const R = refineFinish(fr, L.startX, Math.sign(L.startX - L.finishX), finishT);
  const motionFinishT = finishT;
  finishT = R.finishT;
  const edges = [startT, ...marks, finishT];
  const legs = edges.slice(1).map((e, k) => (e - edges[k]) / 1000);
  return {
    startT,
    finishT,
    time: (finishT - startT) / 1000,
    frameMs,
    shake,
    ratio: peak / hi,
    legs,
    splits: edges.slice(1).map(e => (e - startT) / 1000),
    finishSource: R.source,
    finishReason: R.reason,
    finishDeltaMs: R.deltaMs,
    poseFrames: R.poseFrames,
    motionFinishT,
  };
}
