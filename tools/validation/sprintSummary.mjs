// The numbers the sprint check prints, from the frame records of one clip. Pure: no browser, no file, no clock.
//
// A record is what the capture loop keeps for each frame: { t (ms), e, n, cx, gm, gx, gy } and, near the finish, tx (the torso x read with the
// pose model). Nothing in a record is an image.
import { sprintAnalyze, shuttleAnalyze, camMove } from "../../ios/iphone-pwa/src/measure/motionTiming.js";
import { effectiveFps } from "../../ios/iphone-pwa/src/measure/confidence.js";
import { finishNote } from "../../ios/iphone-pwa/src/measure/sprintFinish.js";

const r2 = x => (x == null || !isFinite(x) ? null : Math.round(x * 100) / 100);
const r3 = x => (x == null || !isFinite(x) ? null : Math.round(x * 1000) / 1000);

/**
 * @param {Array<Object>} records frames in time order
 * @param {{startX:number, finishX:number}} lines  as fractions of the frame width
 * @param {{shuttle?: boolean, truth?: number|null, poseMs?: number|null}} [opt]
 *   truth: the reference time in seconds (a stopwatch or a timing gate), for the error
 */
export function summarise(records, lines, opt = {}) {
  const shuttle = !!opt.shuttle, truth = opt.truth ?? null;
  const analyse = shuttle ? shuttleAnalyze : sprintAnalyze;
  const withPose = analyse(records, lines);
  const motionOnly = analyse(records.map(({ tx, ...rest }) => rest), lines);       // the same frames without any pose reading: what the old method gives
  const poseFrames = records.filter(f => f.tx != null).length;
  const out = {
    test: shuttle ? "shuttle_run" : "sprint_30m",
    frames: records.length, fps_effective: r2(effectiveFps(records)), pose_frames: poseFrames, pose_ms: r2(opt.poseMs ?? null),
    camera_move_pct: r3(camMove(records)),
  };
  if (withPose.err) return { ...out, error: withPose.err, motion_only_error: motionOnly.err || null, truth_s: truth };
  const err = t => (truth == null || t == null ? null : r3(t - truth));
  return {
    ...out,
    start_s: r3(withPose.startT / 1000),
    finish_source: withPose.finishSource, finish_reason: withPose.finishReason, finish_note: finishNote(withPose),
    time_s: r3(withPose.time),                                  // what the app reports
    time_motion_only_s: motionOnly.err ? null : r3(motionOnly.time),
    pose_minus_motion_ms: withPose.finishDeltaMs == null ? null : Math.round(withPose.finishDeltaMs),
    ...(shuttle ? { legs_s: withPose.legs.map(r3) } : {}),
    truth_s: truth, error_s: err(withPose.time), error_motion_only_s: motionOnly.err ? null : err(motionOnly.time),
  };
}

/** Several clips: the mean absolute error of the reported time and of the motion-only time, over the clips that have a truth. */
export function agreementOverClips(rows) {
  const have = rows.filter(r => r.error_s != null);
  if (!have.length) return null;
  const mae = k => have.filter(r => r[k] != null).reduce((s, r, _, a) => s + Math.abs(r[k]) / a.length, 0);
  return { clips: have.length, mae_s: r3(mae("error_s")), mae_motion_only_s: r3(mae("error_motion_only_s")) };
}
