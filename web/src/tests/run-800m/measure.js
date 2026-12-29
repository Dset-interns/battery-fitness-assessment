// 800 m run: the laps and the time, read from who crosses the line.
import { RUN_MAX_SPEED_M_S, sprPrelude } from "../shared/motionTiming.js";

/** @typedef {import("../../shared/types.js").MotionFrame} MotionFrame */
/** @typedef {import("../../shared/types.js").TrackLines} TrackLines */
/** @typedef {import("../shared/motionTiming.js").AnalysisError} AnalysisError */
/** @typedef {import("../shared/motionTiming.js").EnduranceAnalysis} EnduranceAnalysis */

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
