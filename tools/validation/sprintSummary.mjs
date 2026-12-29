// The numbers the sprint check prints, from the frame records of one clip. Pure: no browser, no file, no clock.
//
// A record is what the capture loop keeps for each frame: { t (ms), e, n, cx, gm, gx, gy } and, near the finish, tx
// (the torso x read with the
// pose model). Nothing in a record is an image.
import { camMove } from "../../web/src/tests/shared/motionTiming.js";
import { sprintAnalyze } from "../../web/src/tests/sprint-30m/measure.js";
import { shuttleAnalyze } from "../../web/src/tests/shuttle/measure.js";
import { effectiveFps } from "../../web/src/scoring/confidence.js";
import { finishNote } from "../../web/src/tests/shared/runFinish.js";

/**
 * One frame record of the capture loop.
 * @typedef {object} FrameRecord
 * @property {number} t  ms
 * @property {number} e  share of pixels that changed
 * @property {number} n  changed cells
 * @property {number|null} cx  motion centre across the frame, 0..1, or null
 * @property {number} gm  global motion
 * @property {number|null} [gx]
 * @property {number|null} [gy]
 * @property {number|null} [tx]  the torso x read with the pose model, near the finish
 */
/**
 * What sprintAnalyze or shuttleAnalyze gives when the recording cannot be read. @typedef {{err: string}}
 * AnalysisFailure
 */
/**
 * What sprintAnalyze or shuttleAnalyze gives when it can (the fields this module reads).
 * @typedef {object} AnalysisSuccess
 * @property {undefined} [err]
 * @property {number} startT
 * @property {number} finishT
 * @property {number} time
 * @property {string} [finishSource]
 * @property {string|null} [finishReason]
 * @property {number|null} [finishDeltaMs]
 * @property {number} [poseFrames]
 * @property {number[]} [legs]  the shuttle only
 */
/** @typedef {AnalysisFailure | AnalysisSuccess} Analysis */
/**
 * The numbers printed for one clip.
 * @typedef {object} SprintSummary
 * @property {string} test
 * @property {number} frames
 * @property {number|null} fps_effective
 * @property {number} pose_frames
 * @property {number|null} pose_ms
 * @property {number|null} camera_move_pct
 * @property {number|null} truth_s
 * @property {string} [error]  the analysis could not read the recording
 * @property {string|null} [motion_only_error]
 * @property {number|null} [start_s]
 * @property {string} [finish_source]
 * @property {string|null} [finish_reason]
 * @property {string} [finish_note]
 * @property {number|null} [time_s]
 * @property {number|null} [time_motion_only_s]
 * @property {number|null} [pose_minus_motion_ms]
 * @property {Array<number|null>} [legs_s]
 * @property {number|null} [error_s]
 * @property {number|null} [error_motion_only_s]
 */

/** @param {Analysis} a @returns {a is AnalysisFailure} */
const failed = a => !!a.err;
/** @param {number|null|undefined} x */
const r2 = x => (x == null || !isFinite(x) ? null : Math.round(x * 100) / 100);
/** @param {number|null|undefined} x */
const r3 = x => (x == null || !isFinite(x) ? null : Math.round(x * 1000) / 1000);

/**
 * @param {FrameRecord[]} records frames in time order
 * @param {{startX:number, finishX:number}} lines  as fractions of the frame width
 * @param {{shuttle?: boolean, truth?: number|null, poseMs?: number|null}} [opt]
 *   truth: the reference time in seconds (a stopwatch or a timing gate), for the error
 * @returns {SprintSummary}
 */
export function summarise(records, lines, opt = {}) {
  const shuttle = !!opt.shuttle,
    truth = opt.truth ?? null;
  const analyse = shuttle ? shuttleAnalyze : sprintAnalyze;
  // the analysers return plain objects: { err } when the recording cannot be read, the timing fields otherwise
  const withPose = /** @type {Analysis} */ (analyse(records, lines));
  const motionOnly = /** @type {Analysis} */ (
    analyse(
      records.map(({ tx, ...rest }) => rest),
      lines,
    )
  ); // the same frames without any pose reading: what the old method gives
  const poseFrames = records.filter(f => f.tx != null).length;
  const out = {
    test: shuttle ? "shuttle_run" : "sprint_30m",
    frames: records.length,
    fps_effective: r2(effectiveFps(records)),
    pose_frames: poseFrames,
    pose_ms: r2(opt.poseMs ?? null),
    camera_move_pct: r3(camMove(records)),
  };
  if (failed(withPose))
    return {
      ...out,
      error: withPose.err,
      motion_only_error: failed(motionOnly) ? motionOnly.err || null : null,
      truth_s: truth,
    };
  /** @param {number|null|undefined} t */
  const err = t => (truth == null || t == null ? null : r3(t - truth));
  return {
    ...out,
    start_s: r3(withPose.startT / 1000),
    finish_source: withPose.finishSource,
    finish_reason: withPose.finishReason,
    finish_note: finishNote(withPose),
    time_s: r3(withPose.time), // what the app reports
    time_motion_only_s: failed(motionOnly) ? null : r3(motionOnly.time),
    pose_minus_motion_ms: withPose.finishDeltaMs == null ? null : Math.round(withPose.finishDeltaMs),
    ...(shuttle ? { legs_s: /** @type {number[]} */ (withPose.legs).map(r3) } : {}), // a shuttle result always has its legs
    truth_s: truth,
    error_s: err(withPose.time),
    error_motion_only_s: failed(motionOnly) ? null : err(motionOnly.time),
  };
}

/**
 * Several clips: the mean absolute error of the reported time and of the motion-only time, over the clips that have a
 * truth.
 * @param {Array<{error_s?: number|null, error_motion_only_s?: number|null}>} rows
 */
export function agreementOverClips(rows) {
  const have = rows.filter(r => r.error_s != null);
  if (!have.length) return null;
  /** @param {"error_s"|"error_motion_only_s"} k */
  const mae = k =>
    have.filter(r => r[k] != null).reduce((s, r, _, a) => s + Math.abs(/** @type {number} */ (r[k])) / a.length, 0);
  return { clips: have.length, mae_s: r3(mae("error_s")), mae_motion_only_s: r3(mae("error_motion_only_s")) };
}
