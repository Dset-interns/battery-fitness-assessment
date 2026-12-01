// The finish of a timed run read from the torso (ruling C48: the clock stops when the torso crosses the line, not when the
// fastest-moving part of the body does).
//
// The hybrid: the motion analysers (motionTiming.js) find the crossing approximately and cheaply. The pose model is then run only on
// the frames close to that crossing, and the finish time is the moment the torso midpoint (the centre of the shoulders and the hips)
// crosses the finish line, interpolated between the two frames that bracket it. The start stays at first movement.
// When the pose could not be read there, the motion estimate stands, and the caller caps the confidence at amber with the reason.
//
// Everything here is pure: no DOM, no clock, no model. The page supplies pose landmarks and records `tx` (the torso x, 0..1 across the
// frame, in the same coordinates as `cx` and the lines) on the frames it ran the pose on.

/** Half-width of the window around the approximate crossing in which the pose is read, in ms (owner decision, 2 Dec 2026: ±0.5 s). */
export const POSE_WINDOW_MS = 500;
/** How early before the predicted crossing the live loop starts the pose (the window plus a margin for the motion centre being ahead of the torso). Own design. */
export const POSE_LEAD_MS = 650;
/** How long after the crossing the live loop keeps reading the pose. Own design. */
export const POSE_TRAIL_MS = 650;
/** A landmark is used when its visibility is at least this (the model's own 0..1 score). Own design. */
export const POSE_MIN_VISIBILITY = 0.5;
/** The two frames that bracket the crossing may be at most this far apart for the interpolation to be trusted. 250 ms is 1.5 m at 6 m/s. Own design. */
export const POSE_MAX_GAP_MS = 250;
/** A pose crossing this far from the motion crossing is not believed (the wrong person, or a bad detection). Own design: window plus margin. */
export const POSE_MAX_DISAGREE_MS = 650;

const SHOULDERS = [11, 12], HIPS = [23, 24];

/** @typedef {"no_pose"|"too_few"|"no_crossing"|"gap"|"disagree"} FinishReason */

/** Why the torso time was not used. */
export const FINISH_REASONS = Object.freeze({
  NO_POSE: "no_pose",           // the pose was never read near the line
  TOO_FEW: "too_few",           // fewer than two usable pose frames in the window
  NO_CROSSING: "no_crossing",   // the torso was not seen on both sides of the line
  GAP: "gap",                   // the frames around the crossing are too far apart
  DISAGREE: "disagree",         // the pose and the motion crossing are too far apart
});

/**
 * Mean x of the listed landmarks that are visible enough, or null when none is.
 * @param {Array<{x:number, visibility?:number}>} lm
 * @param {number[]} ids
 * @returns {number|null}
 */
const meanVis = (lm, ids) => {
  const ok = ids.map(i => lm[i]).filter(p => p && isFinite(p.x) && (p.visibility ?? 1) >= POSE_MIN_VISIBILITY);
  return ok.length ? ok.reduce((s, p) => s + p.x, 0) / ok.length : null;
};

/**
 * The x of the torso midpoint (middle of the shoulder centre and the hip centre) of one detected person, 0..1 across the frame,
 * or null when a pair of landmarks (both shoulders, or both hips) is not visible enough.
 * @param {Array<{x:number, visibility?:number}>|null|undefined} lm  the 33 pose landmarks, normalised
 * @returns {number|null}
 */
export function torsoMidX(lm) {
  if (!Array.isArray(lm)) return null;
  const s = meanVis(lm, SHOULDERS), h = meanVis(lm, HIPS);
  return s == null || h == null ? null : (s + h) / 2;
}

/**
 * Which of the detected people is the athlete: the one whose torso is closest to where the motion is (the motion centre `cx`).
 * A bystander or a coach standing still does not move the motion centre. Returns the index into `people`, or -1 when none has a torso.
 * @param {Array<Array<{x:number, visibility?:number}>>|null|undefined} people
 * @param {number|null} cx
 * @returns {number}
 */
export function pickAthleteByMotion(people, cx) {
  let best = -1, bd = Infinity;
  (people || []).forEach((lm, i) => {
    const x = torsoMidX(lm); if (x == null) return;
    const d = cx == null ? 0 : Math.abs(x - cx);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

/**
 * Should the pose be read on the next frame? True from POSE_LEAD_MS before the motion centre is predicted to reach the line until
 * POSE_TRAIL_MS after it. The prediction uses the speed of the motion centre over the last frames.
 * @param {Array<{t:number, cx:number|null}>} fr  the frames recorded so far
 * @param {number} lineX  the line, as a fraction of the frame width
 * @param {number} dir  +1 when the athlete runs towards larger x, -1 towards smaller
 * @returns {boolean}
 */
export function wantPose(fr, lineX, dir) {
  /** @type {Array<{t:number, cx:number|null}>} */
  const last = [];
  for (let i = fr.length - 1; i >= 0 && last.length < 6; i--) if (fr[i].cx != null) last.push(fr[i]);
  if (last.length < 3) return false;
  const a = last[last.length - 1], b = last[0], dt = b.t - a.t;
  if (!(dt > 0)) return false;
  const v = (/** @type {number} */ (b.cx) - /** @type {number} */ (a.cx)) / dt * dir;   // per ms, towards the line (the frames in `last` all have a cx)
  if (!(v > 1e-6)) return false;
  const toLine = (lineX - /** @type {number} */ (b.cx)) * dir;                     // positive before the line
  const tCross = toLine / v;                               // ms until the crossing (negative: already past)
  return tCross <= POSE_LEAD_MS && tCross >= -POSE_TRAIL_MS;
}

/**
 * The time the torso midpoint crosses the line, from the frames that carry `tx`, interpolated between the two that bracket it.
 * Only frames within POSE_WINDOW_MS of the approximate crossing `aroundT` are read. The crossing must be confirmed by the next frame
 * (if there is one) being on the far side too, so one jittery detection does not stop the clock.
 * @param {Array<{t:number, tx?:number|null}>} fr  frames, in time order
 * @param {number} lineX
 * @param {number} dir
 * @param {number} aroundT  the approximate crossing from the motion analyser, ms
 * @returns {{t:number, frames:number, reason?: undefined} | {reason:FinishReason, frames:number}}
 */
export function torsoCrossing(fr, lineX, dir, aroundT) {
  const s = fr.filter(f => f.tx != null && isFinite(f.tx) && Math.abs(f.t - aroundT) <= POSE_WINDOW_MS + POSE_MAX_GAP_MS);
  if (!s.length) return { reason: FINISH_REASONS.NO_POSE, frames: 0 };
  if (s.length < 2) return { reason: FINISH_REASONS.TOO_FEW, frames: s.length };
  const side = (/** @type {{tx?:number|null}} */ f) => (/** @type {number} */ (f.tx) - lineX) * dir;   // only frames with a tx are in `s`
  let wide = false;
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1], b = s[i];
    if (side(a) < 0 && side(b) >= 0) {
      if (s[i + 1] && side(s[i + 1]) < 0) continue;       // jitter: back behind the line on the next frame
      if (b.t - a.t > POSE_MAX_GAP_MS) { wide = true; continue; }
      const f = Math.min(1, Math.max(0, (lineX - /** @type {number} */ (a.tx)) / ((/** @type {number} */ (b.tx) - /** @type {number} */ (a.tx)) || 1e-9)));
      return { t: a.t + f * (b.t - a.t), frames: s.length };
    }
  }
  return { reason: wide ? FINISH_REASONS.GAP : FINISH_REASONS.NO_CROSSING, frames: s.length };
}

/**
 * The finish time to use: the torso crossing when it was read and agrees with the motion crossing, otherwise the motion crossing.
 * @param {Array<{t:number, tx?:number|null}>} fr  frames
 * @param {number} lineX
 * @param {number} dir
 * @param {number} motionT  the motion analyser's finish time, ms
 * @returns {{finishT:number, source:"pose"|"motion", reason:FinishReason|null, deltaMs:number|null, poseFrames:number}}
 */
export function refineFinish(fr, lineX, dir, motionT) {
  const c = torsoCrossing(fr, lineX, dir, motionT);
  if (c.reason) return { finishT: motionT, source: "motion", reason: c.reason, deltaMs: null, poseFrames: c.frames };
  const delta = c.t - motionT;
  if (Math.abs(delta) > POSE_MAX_DISAGREE_MS) return { finishT: motionT, source: "motion", reason: FINISH_REASONS.DISAGREE, deltaMs: delta, poseFrames: c.frames };
  return { finishT: c.t, source: "pose", reason: null, deltaMs: delta, poseFrames: c.frames };
}

const REASON_TEXT = Object.freeze({
  [FINISH_REASONS.NO_POSE]: "the pose AI was not read near the line (it may still have been loading, or the athlete was too small or hidden)",
  [FINISH_REASONS.TOO_FEW]: "fewer than two usable pose frames near the line",
  [FINISH_REASONS.NO_CROSSING]: "the torso was not seen on both sides of the line",
  [FINISH_REASONS.GAP]: "the pose frames around the crossing were too far apart",
  [FINISH_REASONS.DISAGREE]: "the pose and the motion disagreed by more than half a second (the wrong person may have been followed)",
});

/**
 * One English sentence for the audit line and the method: what the finish time follows, and when it is the motion centre, why.
 * @param {{finishSource?: string, finishReason?: string|null, finishDeltaMs?: number|null, poseFrames?: number}} an  a result of sprintAnalyze or shuttleAnalyze
 */
export function finishNote(an) {
  if (an.finishSource === "pose") return `finish read from the torso midpoint with the pose AI (${an.poseFrames} pose frames; ${Math.round(an.finishDeltaMs ?? 0)} ms from the motion estimate)`;
  const why = /** @type {Readonly<Record<string, string>>} */ (REASON_TEXT)[/** @type {string} */ (an.finishReason)] || "the pose AI could not be read";
  return `finish read from the motion centre, not the torso, because ${why}; capped at amber`;
}
