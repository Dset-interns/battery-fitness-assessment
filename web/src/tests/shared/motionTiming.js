// Timing the runs from video motion, with no pose model: the 30 m sprint, the 4 x 10 m shuttle and the 800 m run.
//
// The capture loop gives one record per frame: { t (ms), e (share of pixels that changed), n (changed cells), cx
// (0..1 across the frame, or null), gm (global motion) }. The analysers read those records and a set of lines the
// assessor tapped on the picture, as fractions of the frame width. They are pure: no DOM, no clock, no global
// state; the result is a plain object, or { err } when the recording cannot be read, with the reason.
//
// Moved unchanged from web/index.html (task A1).
import { median } from "../../shared/numeric.js";
import { refineFinish } from "./runFinish.js";
/** @typedef {import("../../shared/types.js").MotionFrame} MotionFrame */
/** @typedef {import("../../shared/types.js").TrackLines} TrackLines */
/** @typedef {import("../../shared/types.js").StartFinishLines} StartFinishLines */

/**
 * What an analyser gives back when the recording cannot be read: the reason in `err` (the page words it), and
 * what was learned so far.
 * @typedef {Object} AnalysisError
 * @property {string} err "lines", "short", "shake", "nostart", "nofinish", "turns" or "laps"
 * @property {number} [frameMs]
 * @property {number} [shake]
 * @property {number} [s0]
 * @property {number} [i0]
 * @property {number} [lengths] shuttle: how many legs were seen
 * @property {number} [seen] 800 m: laps seen
 * @property {number} [laps] 800 m: laps needed
 */
/**
 * The fields the 30 m and shuttle results share about how the finish was read (see refineFinish in sprintFinish.js).
 * @typedef {Object} FinishReading
 * @property {"pose"|"motion"} finishSource
 * @property {import("./runFinish.js").FinishReason|null} finishReason
 * @property {number|null} finishDeltaMs
 * @property {number} poseFrames
 * @property {number} motionFinishT  the motion analyser's own finish time, ms
 */
/**
 * @typedef {{err?: undefined, startT: number, finishT: number, time: number, frameMs: number, gaps: number,
 *   shake: number, ratio: number, s0: number, i0: number, i1: number} & FinishReading} SprintAnalysis
 */
/**
 * @typedef {{err?: undefined, startT: number, finishT: number, time: number, frameMs: number, shake: number,
 *   ratio: number, legs: number[], splits: number[]} & FinishReading} ShuttleAnalysis
 */
/**
 * @typedef {{err?: undefined, startT: number, finishT: number, time: number, frameMs: number, shake: number,
 *   ratio: number, splits: number[], lapTimes: number[], uneven: boolean, seen: number, laps: number, lapM:
 *   number}} EnduranceAnalysis
 */

// How much the camera moved during the recording, as the spread of the per-frame shift, in per cent of the frame width.
// A phone on a stand gives about 0; a phone held in the hand gives a few tenths of a per cent or more.
/**
 * @param {Array<{gx?: number|null}>} fr
 * @returns {number}
 */
export function camMove(fr) {
  const v = /** @type {number[]} */ (fr.map(f => f.gx).filter(x => x != null && isFinite(x)));
  if (v.length < 5) return 0; // the filter keeps only numbers
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return 100 * Math.sqrt(v.reduce((a, b) => a + (b - m) * (b - m), 0) / v.length);
}

/**
 * Nobody runs 800 m faster than this (m/s): the men's world record is 7.9. A crossing that comes sooner after
 * the last one than a lap at this speed was somebody else, and is not counted (virtual tests, 27 Dec 2026: a
 * person walking past made 400 m into 800 m).
 */
export const RUN_MAX_SPEED_M_S = 8;

/**
 * The picture is also watched for this long (ms) before the start: a freeze there hides the real start and
 * makes the time too short. Own design.
 */
export const START_WATCH_MS = 1000;

/**
 * The torso and the motion centre may cross the line this far apart (ms) before they are called different. Own
 * design.
 */
export const FINISH_AGREE_MS = 300;

export const HANDHELD_PCT = 0.4; // above this the phone was clearly moving; the result is rated amber and says so

/**
 * What the analysers read first: the lines, the noise floor, and where the movement began. Either an error or
 * the numbers below.
 * @typedef {{err: "lines"|"short"|"shake"|"nostart", frameMs?: number, shake?: number}} PreludeError
 * @typedef {{err?: undefined, dir: number, frameMs: number, shake: number, hi: number, i0: number, s0: number,
 *   c: (i: number) => number|null}} PreludeOk
 */
/**
 * @param {MotionFrame[]} fr
 * @param {TrackLines|null|undefined} L
 * @param {boolean} [oneLine]  the 800 m run: start and finish are the same line (L.lineX)
 * @returns {PreludeError|PreludeOk}
 */
function sprPrelude(fr, L, oneLine) {
  if (oneLine) {
    if (!L || L.lineX == null) return { err: "lines" };
    L = { startX: L.lineX, finishX: L.lineX };
  }
  if (!L || L.startX == null || L.finishX == null) return { err: "lines" };
  const dir = Math.sign(L.finishX - L.startX);
  if (!oneLine && (!dir || Math.abs(L.finishX - L.startX) < 0.2)) return { err: "lines" };
  if (fr.length < 20) return { err: "short" };
  const dts = [];
  for (let i = 1; i < fr.length; i++) if (fr[i].t > fr[i - 1].t) dts.push(fr[i].t - fr[i - 1].t);
  const frameMs = median(dts) || 33.3;
  const nb = Math.max(8, Math.min(24, Math.floor(fr.length * 0.15)));
  const b0 = median(fr.slice(0, nb).map(f => f.e));
  const mad = median(fr.slice(0, nb).map(f => Math.abs(f.e - b0)));
  const hi = b0 + Math.max(5 * mad, 0.0004);
  const lo = b0 + Math.max(2.5 * mad, 0.00015);
  const shake = median(fr.slice(0, nb).map(f => f.gm));
  if (shake > 8) return { err: "shake", frameMs, shake };
  // first movement: energy above the noise floor for 3 frames, close to the start line
  let i0 = -1;
  for (let i = nb; i < fr.length - 3; i++) {
    if (
      fr[i].e > hi &&
      fr[i + 1].e > hi &&
      fr[i + 2].e > hi &&
      fr[i].n >= 6 &&
      [fr[i], fr[i + 1], fr[i + 2]].some(f => f.cx != null && Math.abs(f.cx - /** @type {number} */ (L.startX)) <= 0.2)
    ) {
      i0 = i;
      break;
    }
  }
  if (i0 < 0) return { err: "nostart", frameMs, shake };
  let s0 = i0; // walk back to where the movement began, bridging gaps of up to 2 frames
  for (;;) {
    let j = -1;
    for (let k = 1; k <= 3; k++)
      if (s0 - k >= nb && fr[s0 - k].e > lo) {
        j = s0 - k;
        break;
      }
    if (j < 0) break;
    s0 = j;
  }
  /**
   * The motion centre at frame i, the median of it and its neighbours that have one; null when none has.
   * @param {number} i
   * @returns {number|null}
   */
  const c = i => {
    const w = [fr[i - 1] && fr[i - 1].cx, fr[i].cx, fr[i + 1] && fr[i + 1].cx].filter(v => v != null);
    return w.length ? median(w) : null;
  };
  return { dir, frameMs, shake, hi, i0, s0, c };
}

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

// 800 m endurance run: one line (start and finish) seen by a fixed phone, laps of 400 m (2) or 200 m (4).
// The athlete is tracked by the motion centre, and each pass of the line in the running direction is a crossing.
// The start departure is dropped (it comes sooner than any lap); the last lap's crossing stops the clock.
/**
 * @param {MotionFrame[]} fr
 * @param {TrackLines|null|undefined} lines
 * @returns {EnduranceAnalysis|AnalysisError}
 */
export function enduranceAnalyze(fr, lines) {
  const P = sprPrelude(fr, lines, true);
  if (P.err) return P;
  const L = /** @type {TrackLines & {lineX: number}} */ (lines); // sprPrelude has checked that lineX is there
  const { frameMs, shake, hi, i0, s0, c } = P;
  const lapM = L.lapM === 200 ? 200 : 400;
  const laps = 800 / lapM;
  const X = L.lineX;
  const startT = fr[s0].t;
  let side0 = null;
  for (let i = s0; i <= Math.min(fr.length - 1, i0 + 10); i++) {
    const ci = c(i);
    if (ci != null) {
      side0 = ci;
      break;
    }
  }
  const dir = side0 != null && side0 > X ? -1 : 1; // the athlete starts behind the line
  const events = [];
  let armed = false;
  let prevC = null;
  let prevT = null;
  for (let i = s0; i < fr.length - 1; i++) {
    const ci = c(i);
    if (ci == null) continue;
    const q = (ci - X) * dir;
    if (q <= -0.03) armed = true;
    else if (armed && q >= 0) {
      const pq = prevC == null ? q : (prevC - X) * dir;
      const f = prevC == null ? 1 : Math.min(1, Math.max(0, (0 - pq) / (q - pq || 1e-9)));
      events.push(prevT == null ? fr[i].t : prevT + f * (fr[i].t - prevT));
      armed = false;
    }
    prevC = ci;
    prevT = fr[i].t;
  }
  /** @type {number[]} */ const lapEv = [];
  for (const tm of events)
    if (tm - (lapEv.length ? lapEv[lapEv.length - 1] : startT) >= (1000 * lapM) / RUN_MAX_SPEED_M_S) lapEv.push(tm);
  if (lapEv.length < laps) return { err: "laps", seen: lapEv.length, laps, frameMs, shake };
  const finishT = lapEv[laps - 1];
  const marks = lapEv.slice(0, laps).map(tm => (tm - startT) / 1000);
  const lapTimes = marks.map((m, k) => m - (k ? marks[k - 1] : 0));
  const uneven =
    Math.max(...lapTimes) > 1.8 * Math.min(...lapTimes) || (laps > 1 && Math.min(...lapTimes.slice(1)) < 20);
  let peak = 0;
  for (let i = i0; i < Math.min(fr.length, i0 + 30); i++) peak = Math.max(peak, fr[i].e);
  return {
    startT,
    finishT,
    time: (finishT - startT) / 1000,
    frameMs,
    shake,
    ratio: peak / hi,
    splits: marks,
    lapTimes,
    uneven,
    seen: laps,
    laps,
    lapM,
  };
}
