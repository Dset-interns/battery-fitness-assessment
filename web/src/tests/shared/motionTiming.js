// Timing the runs from video motion, with no pose model: the 30 m sprint, the 4 x 10 m shuttle and the 800 m run.
//
// The capture loop gives one record per frame: { t (ms), e (share of pixels that changed), n (changed cells), cx
// (0..1 across the frame, or null), gm (global motion) }. The analysers read those records and a set of lines the
// assessor tapped on the picture, as fractions of the frame width. They are pure: no DOM, no clock, no global
// state; the result is a plain object, or { err } when the recording cannot be read, with the reason.
//
// Moved unchanged from web/index.html (task A1).
import { median } from "../../shared/numeric.js";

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
export function sprPrelude(fr, L, oneLine) {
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
