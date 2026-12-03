// Sit-up counting: ONE incremental state machine, used frame by frame while the athlete performs and again, with the recorded
// frames, for the final score. The live count and the final count therefore cannot disagree.
//
// Pure: no DOM, no clock, no global state. Every function returns new values and never changes its arguments. All times are
// the frame times (ms) given by the caller.
//
// Rules (KHOJ handbook, October 2026, Test 9 "Sit-ups"):
//   K-9.9   the count starts on "go" (frames before `goMs` are not counted, and a rep begun before "go" is ignored);
//   K-9.11  only reps finished inside the window count (45 s under KHOJ; the profile decides), a rep in progress at the stop does not;
//   K-9.13  2a: the fingers stay clasped behind the neck;
//   K-9.15  2b: both elbows come forward without pushing off the floor with the elbow;
//   K-9.14  2c: the elbows and the shoulder blades return flat to the floor before the next sit-up;
//   K-9.16  a foul voids that sit-up only; the others still count.
// Owner answer of 30 Nov (docs/matrix U-ANS.16, U-ANS.17): a knee angle over 90 degrees is shown amber with the measured angle and
// NEVER cancels a rep.

import { median, pct } from "../core/numeric.js";
import { currentLang } from "../core/i18n.js";
import { reason, renderReason, foulCode, rejectKindOf } from "../core/reasons.js";

/** A frame exactly on the end of the window is inside it: this much (ms) is allowed for the rounding of adding times, so the same set gives the same count whenever it started. */
const TIME_EPS_MS = 1e-6;
/** Knee angle (hip-knee-ankle) above which the set is flagged amber: KHOJ K-9.4 "the angle at the knees is less than 90 degrees". */
export const KNEE_AMBER_DEG = 90;
/** Flat on the back: torso at most 28 degrees above the floor and hip angle at least 104 (start position, K-9.2; margins for pose noise). */
export const FLAT_TORSO_MAX_DEG = 28;
export const FLAT_HIP_MIN_DEG = 104;
/** Top of the curl: torso at least 46 degrees and hip angle at most 90 (K-9.7: head and elbows forward, elbows to the knees). */
export const TOP_TORSO_MIN_DEG = 46;
export const TOP_HIP_MAX_DEG = 90;
/** The torso has started to rise once it is above this angle; used to time the elbow push-off check (2b). */
export const RISE_START_TORSO_DEG = 32;
/** A rep needs a curl of at least this many degrees from its lowest to its highest torso angle (K-9.7). */
export const MIN_CURL_RANGE_DEG = 24;
/** The nearest elbow-to-knee distance, as a share of the thigh length, at which the elbows count as touching the knees (K-9.7). */
export const ELBOW_KNEE_MAX_RATIO = 0.68;
/** Median wrist-to-ear distance, as a share of the torso length, above which the hands are off the neck (2a, K-9.13). */
export const WRIST_EAR_MAX_RATIO = 0.85;
/** The elbow may drop back toward the floor by this share of the torso length while the torso rises before it is a push-off (2b, K-9.15). */
export const PUSHOFF_DROP_RATIO = 0.25;
/** At the end of a rep the elbow may stay this share of the torso length above its flat-on-the-floor height before it is a 2c foul (K-9.14). */
export const ELBOW_FLAT_TOLERANCE_RATIO = 0.55;
/** Smallest torso length in pixels used to scale the elbow checks, so a tiny or missing torso cannot make them hair-triggers. */
export const MIN_TORSO_PX = 40;
/** How many recent samples the running references (flat elbow height, torso length) use. */
const REF_SAMPLES = 30;
/** A rep that is still going up at the stop is reported only when at least this many of its frames were seen. */
const MIN_IN_PROGRESS_FRAMES = 4;

/**
 * @typedef {Object} SitUpFrame One usable frame (the posture gate said postureOk). Angles in degrees, times in ms.
 * @property {number} t
 * @property {boolean} [postureOk]
 * @property {number} torsoDeg   torso angle above the floor, 0 = flat on the back
 * @property {number} hipDeg     shoulder-hip-knee angle
 * @property {number} [kneeDeg]  hip-knee-ankle angle
 * @property {number|null} [elbowKnee]  elbow-to-knee distance as a share of the thigh length
 * @property {number|null} [wristEar]   wrist-to-ear distance as a share of the torso length
 * @property {number} [elbowY]   elbow height in pixels (y grows downward)
 * @property {number} [torsoPx]  torso length in pixels
 */

/**
 * @typedef {Object} SitUpSample One frame after the 3-frame median smoothing.
 * @property {number} t
 * @property {number} hip
 * @property {number} torso
 * @property {number} knee
 * @property {number|null} elbowKnee
 * @property {number|null} wristEar
 * @property {number} elbowY
 */

/**
 * @typedef {Object} RepRecord One finished rep.
 * @property {number} n          1-based position among all finished reps, fouled or not
 * @property {boolean} valid
 * @property {number} tMs        time the athlete was flat again
 * @property {string[]} fouls    rule labels, empty when valid
 * @property {number} kneeDeg    85th percentile of the smoothed knee angle during the rep
 * @property {number} flatDeg    lowest torso angle of the rep
 * @property {number} curlDeg    highest torso angle of the rep
 */

/**
 * @typedef {Object} SitUpState
 * @property {number} windowSec
 * @property {number|null} goMs      time of "go"; null until the first usable frame when the caller gave none
 * @property {boolean} done          the window has ended
 * @property {"WAIT"|"DOWN"|"UP"} phase
 * @property {Array<{hip:number,torso:number,knee:number}>} recent   the last raw angles, for the 3-frame median
 * @property {SitUpSample[]} down   smoothed samples since the athlete was last flat
 * @property {SitUpSample[]} up     smoothed samples of the rise (from the top of the curl)
 * @property {number|null} riseStartMs
 * @property {number} riseMinElbowY
 * @property {boolean} pushoff
 * @property {number[]} flatElbowY   recent elbow heights while flat on the back
 * @property {number[]} torsoPxRecent
 * @property {RepRecord[]} reps
 * @property {number} valid          reps that count
 * @property {number|null} startKneeDeg  smoothed knee angle when the athlete first lay flat after "go"
 * @property {number} minTorso       lowest smoothed torso angle seen after "go"
 * @property {number} maxTorso
 * @property {number} minHip
 * @property {number} maxHip
 * @property {number} frames         frames used after "go"
 */

/**
 * A fresh counter.
 * @param {{windowSec: number, goMs?: number|null}} o  windowSec from the protocol profile; goMs the time of "go" (null: the first usable frame)
 * @returns {SitUpState}
 */
export function newSitUpCount({ windowSec, goMs = null }) {
  return {
    windowSec, goMs, done: false, phase: "WAIT", recent: [], down: [], up: [], riseStartMs: null, riseMinElbowY: Infinity, pushoff: false,
    flatElbowY: [], torsoPxRecent: [], reps: [], valid: 0, startKneeDeg: null, minTorso: Infinity, maxTorso: -Infinity, minHip: Infinity,
    maxHip: -Infinity, frames: 0,
  };
}

/** The 3-frame median of the last three raw values (the same smoothing for the live and the final count). */
/** @param {SitUpState["recent"]} recent @param {"hip"|"torso"|"knee"} k @returns {number} */
const med3 = (recent, k) => median(recent.map(x => x[k]));
/** @param {number} torso @param {number} hip @returns {boolean} */
const isFlat = (torso, hip) => torso <= FLAT_TORSO_MAX_DEG && hip >= FLAT_HIP_MIN_DEG;
/** A copy of `arr` with `v` added, keeping the last `max`. @template T @param {T[]} arr @param {T} v @param {number} max @returns {T[]} */
const push = (arr, v, max) => { const a = arr.concat([v]); return a.length > max ? a.slice(a.length - max) : a; };
/** @param {unknown} v @returns {v is number} */
const finite = v => typeof v === "number" && Number.isFinite(v);

/**
 * Feed one frame.
 * @param {SitUpState} state
 * @param {SitUpFrame} f
 * @returns {{state: SitUpState, event: null | {type:"rep", rep: RepRecord, valid: number} | {type:"time_up"}}}
 *   event "rep": a rep just finished (fouled or not); "time_up": the window just ended.
 */
export function stepSitUpCount(state, f) {
  if (state.done || !finite(f.t)) return { state, event: null };
  // The window ends on the clock, not on whether the athlete is in view: a frame with no usable pose still ends the set.
  if (state.goMs !== null && f.t > state.goMs + state.windowSec * 1000 + TIME_EPS_MS) return { state: { ...state, done: true }, event: { type: "time_up" } };
  if (f.postureOk === false || !finite(f.torsoDeg) || !finite(f.hipDeg)) return { state, event: null };
  const goMs = state.goMs === null ? f.t : state.goMs;
  const recent = push(state.recent, { hip: f.hipDeg, torso: f.torsoDeg, knee: finite(f.kneeDeg) ? f.kneeDeg : 90 }, 3);
  const base = { ...state, goMs, recent };
  if (f.t < goMs) return { state: base, event: null };      // before "go": nothing counts, and a rep begun now is ignored

  const hip = med3(recent, "hip"), torso = med3(recent, "torso"), knee = med3(recent, "knee");
  const elbowY = finite(f.elbowY) ? f.elbowY : 0;
  const g = { t: f.t, hip, torso, knee, elbowKnee: finite(f.elbowKnee) ? f.elbowKnee : null, wristEar: finite(f.wristEar) ? f.wristEar : null, elbowY };
  const S = {
    ...base, frames: state.frames + 1, minTorso: Math.min(state.minTorso, torso), maxTorso: Math.max(state.maxTorso, torso),
    minHip: Math.min(state.minHip, hip), maxHip: Math.max(state.maxHip, hip),
    torsoPxRecent: finite(f.torsoPx) ? push(state.torsoPxRecent, f.torsoPx, REF_SAMPLES) : state.torsoPxRecent,
  };
  const flat = isFlat(torso, hip);

  if (S.phase === "WAIT") {
    if (!flat) return { state: S, event: null };
    return { state: { ...S, phase: "DOWN", down: [g], up: [], riseStartMs: null, riseMinElbowY: elbowY, pushoff: false,
      flatElbowY: push(S.flatElbowY, elbowY, REF_SAMPLES), startKneeDeg: S.startKneeDeg === null ? knee : S.startKneeDeg }, event: null };
  }

  const medTorsoPx = Math.max(MIN_TORSO_PX, S.torsoPxRecent.length ? median(S.torsoPxRecent) : 120);

  if (S.phase === "DOWN") {
    // An aborted rise (the athlete went up a little and lay back down) must not leave its elbow movement behind: it would be read as
    // a push-off on the next good rep. Lying flat again clears the rise tracking.
    if (flat) {
      return { state: { ...S, down: S.down.concat([g]), riseStartMs: null, riseMinElbowY: elbowY, pushoff: false, flatElbowY: push(S.flatElbowY, elbowY, REF_SAMPLES) }, event: null };
    }
    let { riseStartMs, riseMinElbowY, pushoff } = S;
    if (torso > RISE_START_TORSO_DEG && riseStartMs === null) { riseStartMs = f.t; riseMinElbowY = elbowY; }
    if (riseStartMs !== null) {
      riseMinElbowY = Math.min(riseMinElbowY, elbowY);
      if (elbowY - riseMinElbowY > PUSHOFF_DROP_RATIO * medTorsoPx) pushoff = true;      // 2b: elbow driven back down toward the floor while the torso rises
    }
    if (torso >= TOP_TORSO_MIN_DEG && hip <= TOP_HIP_MAX_DEG) {
      return { state: { ...S, phase: "UP", down: S.down.concat([g]), up: [g], riseStartMs: riseStartMs ?? f.t, riseMinElbowY, pushoff }, event: null };
    }
    return { state: { ...S, down: S.down.concat([g]), riseStartMs, riseMinElbowY, pushoff }, event: null };
  }

  // phase UP: the rep ends when the athlete is flat again
  const up = S.up.concat([g]);
  if (!flat) return { state: { ...S, up }, event: null };
  const rep = judgeRep(S, up, g, medTorsoPx);
  const reps = S.reps.concat([rep]);
  return {
    state: { ...S, reps, valid: S.valid + (rep.valid ? 1 : 0), phase: "DOWN", down: [g], up: [], riseStartMs: null, riseMinElbowY: elbowY, pushoff: false,
      flatElbowY: push(S.flatElbowY, elbowY, REF_SAMPLES) },
    event: { type: "rep", rep, valid: S.valid + (rep.valid ? 1 : 0) },
  };
}

/**
 * Decide one finished rep from the frames since the athlete was last flat. Pure.
 * @param {SitUpState} S
 * @param {SitUpSample[]} up
 * @param {SitUpSample} last  the frame that ended the rep
 * @param {number} medTorsoPx
 * @returns {RepRecord}
 */
function judgeRep(S, up, last, medTorsoPx) {
  const frames = S.down.concat(up);
  /** @type {string[]} */
  const fouls = [];
  const we = frames.map(x => x.wristEar).filter(finite);
  if (we.length && median(we) > WRIST_EAR_MAX_RATIO) fouls.push("2a");
  const flatDeg = Math.min(...S.down.map(x => x.torso)), curlDeg = Math.max(...up.map(x => x.torso));
  if (S.pushoff) fouls.push("2b-pushoff");
  if (curlDeg - flatDeg < MIN_CURL_RANGE_DEG) fouls.push("2b-partial");
  const ek = up.map(x => x.elbowKnee).filter(finite);
  if (ek.length && Math.min(...ek) > ELBOW_KNEE_MAX_RATIO) fouls.push("2b-knees");
  const floorY = S.flatElbowY.length ? median(S.flatElbowY) : last.elbowY;
  if (last.elbowY < floorY - ELBOW_FLAT_TOLERANCE_RATIO * medTorsoPx) fouls.push("2c");
  const kneeDeg = pct(frames.map(x => x.knee), 0.85);
  return { n: S.reps.length + 1, valid: fouls.length === 0, tMs: last.t, fouls, kneeDeg, flatDeg, curlDeg };
}

/** The rule a foul label belongs to, as the handbook numbers it: "2a", "2b" (for 2b-pushoff, 2b-partial, 2b-knees) or "2c". K-9.13, K-9.15 and K-9.14. @param {string} label @returns {string} */
export const ruleOf = label => label.slice(0, 2);
/**
 * The words for a list of foul labels, in the language the page is in now (the live flash on the canvas). The stored result keeps the codes instead.
 * @param {string[]} labels @returns {string}
 */
export function foulText(labels) {
  const lang = currentLang(), rule = lang === "hi" ? "नियम" : "Rule";
  return labels.map(l => `${rule} ${ruleOf(l)}: ${renderReason(reason(foulCode(l)), lang)}`).join(" · ");
}

/**
 * The result of a set so far (or at its end), in the shape the report and the sync use (resultSchema 2: codes and numbers, no display text).
 * Confidence: GREEN when every counted rep had bent knees; AMBER (reason KNEE_OVER, with the angle) when the knee angle was over 90 degrees;
 * RED and not valid when no rep counted, with the reason that says why.
 * @param {SitUpState} S
 * @returns {import("../core/types.js").Result & {unit: "reps", kneeDeg: number|null, fouls: number}}
 */
export function sitUpResult(S) {
  /** @type {import("../core/types.js").AuditLine[]} */
  const audit = S.reps.map(r => r.valid
    ? { code: r.kneeDeg > KNEE_AMBER_DEG ? "REP_VALID_KNEE_OVER" : "REP_VALID", params: { n: r.n, flatDeg: r.flatDeg, curlDeg: r.curlDeg, kneeDeg: r.kneeDeg, limit: KNEE_AMBER_DEG }, valid: true }
    : { code: "REP_FOUL", params: { n: r.n, rule: ruleOf(r.fouls[0]), fouls: r.fouls.map(foulCode) }, valid: false, rule: ruleOf(r.fouls[0]) });
  if (S.phase === "UP" && S.up.length >= MIN_IN_PROGRESS_FRAMES) audit.push({ code: "REP_IN_PROGRESS", params: { n: S.reps.length + 1 }, valid: false });
  const fouls = S.reps.filter(r => !r.valid).length;
  const counted = S.reps.filter(r => r.valid);
  const kneeSamples = counted.map(r => r.kneeDeg);
  if (S.startKneeDeg !== null) kneeSamples.push(S.startKneeDeg);
  const kneeDeg = kneeSamples.length ? Math.max(...kneeSamples) : null;
  if (!counted.length) {
    let why;
    if (!S.frames) why = reason("SITUP_NO_FRAMES");
    else if (S.minTorso > FLAT_TORSO_MAX_DEG || S.maxHip < FLAT_HIP_MIN_DEG - 2) why = reason("SITUP_NEVER_FLAT", { minTorso: S.minTorso, maxFlat: FLAT_TORSO_MAX_DEG, minHip: FLAT_HIP_MIN_DEG });
    else if (!S.reps.length) why = reason("SITUP_NO_CYCLE", { range: S.maxTorso - S.minTorso, maxFlat: FLAT_TORSO_MAX_DEG, minTop: TOP_TORSO_MIN_DEG });
    else why = reason("SITUP_ALL_FOULED", { reps: S.reps.length });
    return {
      valid: false, value: null, unit: "reps", confidence: "RED", rejectKind: rejectKindOf(why.code), reasons: [why], method: null,
      audit: audit.length ? audit : [{ ...why, valid: false }], kneeDeg, fouls,
    };
  }
  const amber = kneeDeg !== null && kneeDeg > KNEE_AMBER_DEG;
  return {
    valid: true, value: counted.length, unit: "reps", confidence: amber ? "AMBER" : "GREEN",
    reasons: amber ? [reason("KNEE_OVER", { kneeDeg, limit: KNEE_AMBER_DEG })] : [],
    method: reason("METHOD_SITUPS", { windowSec: S.windowSec, counted: counted.length, reps: S.reps.length, kneeDeg }),
    audit, kneeDeg, fouls,
  };
}

/**
 * Final score from the recorded frames: the same machine, run over all of them.
 * @param {SitUpFrame[]} frames  usable frames, in time order
 * @param {number} windowSec
 * @param {number|null} [goMs]   time of "go"; null: the first frame
 */
export function scoreSitUpFrames(frames, windowSec, goMs = null) {
  let S = newSitUpCount({ windowSec, goMs });
  for (const f of frames) S = stepSitUpCount(S, f).state;
  return sitUpResult(S);
}
