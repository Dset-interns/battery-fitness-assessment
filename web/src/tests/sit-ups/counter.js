// Sit-up counting: ONE incremental state machine, used frame by frame while the athlete performs and again, with
// the recorded frames, for the final score. The live count and the final count therefore cannot disagree.
//
// Pure: no DOM, no clock, no global state. Every function returns new values and never changes its arguments. All
// times are the frame times (ms) given by the caller.
//
// Rules (KHOJ handbook, October 2026, Test 9 "Sit-ups"):
// K-9.9 the count starts on "go" (frames before `goMs` are not counted, and a rep begun before "go" is ignored);
// K-9.11 only reps finished inside the window count (45 s under KHOJ; the profile decides), a rep in progress at
// the stop does not;
// K-9.13 2a: the fingers stay clasped behind the neck;
// K-9.15 2b: both elbows come forward without pushing off the floor with the elbow;
// K-9.14 2c: the elbows and the shoulder blades return flat to the floor before the next sit-up;
// K-9.16 a foul voids that sit-up only; the others still count. Owner answer of 30 Nov (docs/matrix U-ANS.16,
// U-ANS.17): a knee angle over 90 degrees is shown amber with the measured angle and NEVER cancels a rep.
//
// "Can't verify, so AMBER with a reason" (STEP2 brief, common rule 2): when a rule check cannot be done (the
// wrist, the elbow, the floor line or the heel is not seen, there is no scale, too few frames) the reps still
// count, the result is capped at AMBER and carries a reason code that names the rule. A landmark that is not seen
// is never replaced by another one (no shoulder for a hidden elbow). A clear violation is a foul for that rep.
import { foulCode, reason, rejectKindOf, renderReason } from "../../scoring/reasons.js";
import { currentLang } from "../../shared/i18n.js";
import { median, pct } from "../../shared/numeric.js";

/**
 * A frame exactly on the end of the window is inside it: this much (ms) is allowed for the rounding of adding
 * times, so the same set gives the same count whenever it started.
 */
const TIME_EPS_MS = 1e-6;

/**
 * Knee angle (hip-knee-ankle) above which the set is flagged amber: KHOJ K-9.4 "the angle at the knees is less
 * than 90 degrees".
 */
export const KNEE_AMBER_DEG = 90;

/**
 * Flat on the back: torso at most this many degrees above the floor (start position, K-9.2). Starting value
 * from the STEP2 brief J-E; tune from validation (docs/TUNABLES.md).
 */
export const FLAT_TORSO_MAX_DEG = 20;

/**
 * Flat on the back: hip angle at least this (K-9.2; margin for pose noise). Own design from the first pilot;
 * tune from validation.
 */
export const FLAT_HIP_MIN_DEG = 104;

/**
 * Top of the curl: torso at least this many degrees (K-9.7: head and elbows forward, elbows to the knees). Own
 * design; tune from validation.
 */
export const TOP_TORSO_MIN_DEG = 46;

/** Top of the curl: hip angle at most this. Starting value from the STEP2 brief J-E; tune from validation. */
export const TOP_HIP_MAX_DEG = 75;

/**
 * A rep needs a curl of at least this many degrees from its lowest to its highest torso angle (K-9.7). Own
 * design; tune from validation. (With the starting values the gates above already ask for 26, so this is a
 * backstop.)
 */
export const MIN_CURL_RANGE_DEG = 24;

/**
 * The nearest elbow-to-knee distance, as a share of the thigh length, at which the elbows count as touching the
 * knees (K-9.7). Own design; tune from validation.
 */
export const ELBOW_KNEE_MAX_RATIO = 0.68;

/**
 * The 80th percentile of the wrist-to-ear distance in a rep, as a share of the torso length, above which the
 * hands are off the neck (2a, K-9.13). Starting value from the STEP2 brief J-E; tune from validation.
 */
export const WRIST_EAR_MAX_RATIO = 0.45;

/**
 * Which percentile of a rep's wrist-to-ear distances is used for 2a: the 80th, so a hand off the neck for a
 * fifth of the rep is seen (STEP2 brief J-E, not the median).
 */
export const WRIST_EAR_PERCENTILE = 0.8;

/**
 * 2b push-off, K-9.15 "without pushing off the floor with the elbow". The torso has risen this many degrees
 * above that rep's OWN flat angle (the median of its flat frames), not above a fixed angle. Owner decision of 8
 * Dec (STEP2 J-E2): the push-off is the elbow staying within ELBOW_FLAT_TOLERANCE_RATIO of the heel line after
 * the torso has risen this far. Starting value 15 degrees, our own choice: from a flat angle of 8 degrees it is
 * a torso of 23 degrees, where the shoulder is about 0.25 of the torso length (sin 23 minus sin 8) off the
 * floor, the same height as the elbow tolerance, so an elbow still at floor level then is carrying the weight;
 * and it is above the 3 to 4 degrees of pose noise on the torso angle. Tune from validation.
 */
export const PUSHOFF_TORSO_RISE_DEG = 15;

/**
 * The review's PUSHOFF_DROP_RATIO (0.35). Its meaning is TO BE CONFIRMED by the teammate who wrote it ("drop"
 * of what, as a share of what). Until then nothing reads it: it is defined here and listed in docs/TUNABLES.md,
 * and is not in SITUP_THRESHOLDS. Do not use it as a torso rise (owner decision of 8 Dec).
 */
export const PUSHOFF_DROP_RATIO = 0.35;

/**
 * A push-off needs this many frames in a row with the elbow planted while the torso is risen (about 0.1 s at 30
 * fps; one noisy frame is not a push-off). Own design; tune from validation.
 */
export const PUSHOFF_MIN_FRAMES = 3;

/**
 * The elbow counts as "at floor level" when it is at most this share of the torso length above the floor line
 * (the heel or ankle line). Used for the 2b push-off (planted) and for 2c (K-9.14, back flat on the surface).
 * Starting value from the STEP2 brief J-E; tune from validation.
 */
export const ELBOW_FLAT_TOLERANCE_RATIO = 0.25;

/**
 * 2b "bring both elbows forward": at some point in the rise the elbow is at least this share of the torso
 * length ahead of the shoulder, toward the knees. Own design; tune from validation.
 */
export const ELBOW_FORWARD_MIN_RATIO = 0.1;

/**
 * How long after the back is flat the elbows may still be on their way down (ms) before "elbows not on the
 * floor" (2c) is said. The back counts as flat at 20 degrees, a moment before the elbows land, so a slow,
 * correct sit-up was called a foul (virtual tests, 27 Dec 2026: 10 to 15 lost per set). The next rise ends the
 * wait too. Own design; tune from validation.
 */
export const ELBOW_LAND_WAIT_MS = 700;

/**
 * A push-off is only said when the torso went on rising by this much (degrees) while the elbow stayed planted.
 * A number of frames alone meant 0.07 s at 30 pictures a second and 0.3 s at 10, so a slow rise was a foul on a
 * fast phone and not on a slow one. Own design; tune from validation.
 */
export const PUSHOFF_SPAN_DEG = 3;

/**
 * A planted elbow stays where it is; an elbow that leaves with the body rises with the shoulder. Up to this
 * share of the rise of the shoulder is planted. Own design; tune from validation.
 */
export const PUSHOFF_ELBOW_SHARE = 0.35;

/**
 * Lying flat needs the hip open too (FLAT_HIP_MIN_DEG), but not when the back is this flat (degrees): with the
 * heels pulled in close the hip never opens that far, and good sit-ups were lost. Own design.
 */
export const FLAT_TORSO_SURE_DEG = 12;

/** Nobody seen for this long (ms) in the set: sit-ups may be missing, amber. A sit-up takes 1 to 2 s. Own design. */
export const OUT_OF_VIEW_MS = 2500;

/**
 * How far back from the end of a rep (ms) the elbow height is read for 2c: the lowest reading in this window.
 * Own design; tune from validation.
 */
export const END_ELBOW_WINDOW_MS = 400;

/**
 * A rule check needs the landmark in at least this share of the frames it looks at (the wrist in the rep's
 * frames, the elbow in its moving frames, the heel in the frames before the first rise). Under it the check is
 * "could not be done": amber with a reason. 30% for the wrist is from the STEP2 brief J-E; the same share is
 * used for the elbow and the heel (not in the handbook). Tune from validation.
 */
export const MIN_LANDMARK_SHARE = 0.3;

/**
 * The buttocks must be read in at least this many frames of the first reps (the rear of the body outline is
 * read only while the athlete is curled up): fewer is "not found", amber. Own design; tune from validation.
 */
export const MIN_BUTTOCK_SAMPLES = 3;

/**
 * The heel-to-buttocks distance is read in the frames of the first GAP_REPS reps (the heel and the buttocks do
 * not move during a set). Own design; tune from validation.
 */
export const GAP_REPS = 3;

/**
 * Share of the frames after "go" that must have a usable pose; under it the set is amber (reps or fouls may
 * have been missed). Own design; tune from validation.
 */
export const MIN_USABLE_FRAME_SHARE = 0.7;

/**
 * KHOJ Test 9 "heels not more than 30cms (12 inches) from the buttocks" (K-9.3). Measured to the buttocks: the
 * rear of the body outline (see heelCheck and src/vision/bodyOutline.js).
 */
export const HEEL_BUTTOCK_MAX_CM = 30;

/**
 * Hip-to-ankle (thigh plus shin) as a share of standing height, for a scale from the athlete's measured height:
 * the value the broad jump already uses in index.html (Winter 2009, as cited there).
 */
export const LEG_SEGMENT_SHARE = 0.475;

/**
 * Smallest torso length in pixels used to scale the elbow checks, so a tiny or missing torso cannot make them
 * hair-triggers.
 */
export const MIN_TORSO_PX = 40;

/** How many recent samples the running references (flat torso angle, torso length, start heel samples) use. */
const REF_SAMPLES = 30;

/** A rep that is still going up at the stop is reported only when at least this many of its frames were seen. */
const MIN_IN_PROGRESS_FRAMES = 4;

/**
 * Every threshold of the counter, under its constant's name. A counter takes these from its state, so a
 * recorded trace can be scored again with other values (tools/validation/situp_replay.mjs); the live count and
 * the final score use the same ones.
 */
export const SITUP_THRESHOLDS = Object.freeze({
  FLAT_TORSO_MAX_DEG,
  FLAT_HIP_MIN_DEG,
  TOP_TORSO_MIN_DEG,
  TOP_HIP_MAX_DEG,
  MIN_CURL_RANGE_DEG,
  ELBOW_KNEE_MAX_RATIO,
  WRIST_EAR_MAX_RATIO,
  WRIST_EAR_PERCENTILE,
  PUSHOFF_TORSO_RISE_DEG,
  PUSHOFF_MIN_FRAMES,
  ELBOW_FLAT_TOLERANCE_RATIO,
  ELBOW_FORWARD_MIN_RATIO,
  END_ELBOW_WINDOW_MS,
  ELBOW_LAND_WAIT_MS,
  PUSHOFF_SPAN_DEG,
  PUSHOFF_ELBOW_SHARE,
  FLAT_TORSO_SURE_DEG,
  OUT_OF_VIEW_MS,
  MIN_LANDMARK_SHARE,
  MIN_BUTTOCK_SAMPLES,
  GAP_REPS,
  MIN_USABLE_FRAME_SHARE,
  HEEL_BUTTOCK_MAX_CM,
  KNEE_AMBER_DEG,
});

/** @typedef {{ -readonly [K in keyof typeof SITUP_THRESHOLDS]: number }} SitUpThresholds */

/**
 * The default thresholds with some replaced. An unknown name or a value that is not a finite number is an error
 * (fail closed: a typo must not leave a threshold unchanged).
 * @param {Record<string, number>} [overrides]
 * @returns {SitUpThresholds}
 */
export function resolveThresholds(overrides = {}) {
  const out = { ...SITUP_THRESHOLDS };
  for (const [k, v] of Object.entries(overrides)) {
    if (!(k in SITUP_THRESHOLDS)) throw new Error(`unknown sit-up threshold ${k}`);
    if (!finite(v)) throw new Error(`sit-up threshold ${k} must be a finite number`);
    /** @type {Record<string, number>} */ (out)[k] = v;
  }
  return out;
}

/**
 * @typedef {Object} SitUpFrame One usable frame (the posture gate said postureOk). Angles in degrees, times in
 *   ms. A landmark that was not seen is null: it is never filled in from another one.
 * @property {number} t
 * @property {boolean} [postureOk]
 * @property {number} torsoDeg torso angle above the floor, 0 = flat on the back
 * @property {number} hipDeg shoulder-hip-knee angle
 * @property {number} [kneeDeg] hip-knee-ankle angle
 * @property {number|null} [elbowKnee] elbow-to-knee distance as a share of the thigh length
 * @property {number|null} [wristEar] wrist-to-ear distance as a share of the torso length (null: the wrist or
 *   the ear was not seen)
 * @property {number|null} [elbowY] elbow height in pixels (y grows downward); null: the elbow was not seen
 * @property {number|null} [floorY] the floor line in pixels: the heel, else the ankle; null: not seen
 * @property {number|null} [elbowFwd] how far the elbow is ahead of the shoulder toward the knees, as a share of
 *   the torso length
 * @property {boolean} [heelSeen] the heel landmark was seen
 * @property {number|null} [heelButtockPx] distance of the heel from the rear of the body outline (the buttocks)
 *   along the floor, in pixels; null: the heel or the outline was not found
 * @property {number|null} [legPx] thigh plus shin length in pixels, for a scale from the athlete's height
 * @property {number} [torsoPx] torso length in pixels
 */

/**
 * @typedef {Object} SitUpSample One frame after the 3-frame median smoothing.
 * @property {number} t
 * @property {number} hip
 * @property {number} torso
 * @property {number} knee
 * @property {number|null} elbowKnee
 * @property {number|null} wristEar
 * @property {number|null} elbowH elbow height above the floor line as a share of the torso length; null: elbow
 *   or floor not seen
 * @property {number|null} elbowFwd
 */

/**
 * @typedef {Object} RepRecord One finished rep.
 * @property {number} n 1-based position among all finished reps, fouled or not
 * @property {boolean} valid
 * @property {number} tMs time the athlete was flat again
 * @property {string[]} fouls rule labels, empty when valid
 * @property {boolean} incomplete the elbows did not reach the knees: not a sit-up (INCOMPLETE_REP), not
 *   counted, not a rule foul
 * @property {string[]} unverified checks ("2a", "2b", "2c", "incomplete") that could not be done on this rep
 * @property {number} kneeDeg 85th percentile of the smoothed knee angle during the rep
 * @property {number} flatDeg lowest torso angle of the rep
 * @property {number} curlDeg highest torso angle of the rep
 */

/**
 * @typedef {Object} SitUpState
 * @property {number} windowSec
 * @property {SitUpThresholds} th
 * @property {number|null} goMs time of "go"; null until the first usable frame when the caller gave none
 * @property {boolean} done the window has ended
 * @property {"WAIT"|"DOWN"|"UP"} phase
 * @property {Array<{hip:number,torso:number,knee:number}>} recent the last raw angles, for the 3-frame median
 * @property {SitUpSample[]} down smoothed samples since the athlete was last flat
 * @property {SitUpSample[]} up smoothed samples of the rise (from the top of the curl)
 * @property {number[]} baseTorso smoothed torso angles while flat in this rep (its own baseline for the
 *   push-off check)
 * @property {number} pushRun frames in a row with the elbow planted while the torso is risen
 * @property {number|null} pushFrom the torso angle the run is measured from: its first frame, or the frame
 *   before it when the torso jumped over the whole span between the two with the elbow planted
 * @property {number} pushElbow the height of the elbow there, as a share of the torso
 * @property {boolean} pushoff
 * @property {{n: number, until: number}|null} wait the last rep whose elbows were not down yet when the back
 *   was flat, and until when they may still land
 * @property {number|null} lastT time of the last usable frame
 * @property {number} hiddenMs the longest time without a usable frame
 * @property {number[]} torsoPxRecent
 * @property {{open: boolean, samples: Array<{seen: boolean, leg: number|null}>, gaps: number[]}} start the heel
 *   while flat before the first rise (seen, leg length in px) and the heel-to-buttocks readings of the first reps
 * @property {RepRecord[]} reps
 * @property {number} valid reps that count
 * @property {number|null} startKneeDeg smoothed knee angle when the athlete first lay flat after "go"
 * @property {number} minTorso lowest smoothed torso angle seen after "go"
 * @property {number} maxTorso
 * @property {number} minHip
 * @property {number} maxHip
 * @property {number} frames usable frames used after "go"
 * @property {number} dropped frames after "go" with no usable pose
 */

/**
 * A fresh counter.
 * @param {{windowSec: number, goMs?: number|null, thresholds?: Record<string, number>}} o windowSec from the
 *   protocol profile; goMs the time of "go" (null: the first usable frame); thresholds replaces named thresholds
 *   (a replay)
 * @returns {SitUpState}
 */
export function newSitUpCount({ windowSec, goMs = null, thresholds }) {
  return {
    windowSec,
    th: resolveThresholds(thresholds),
    goMs,
    done: false,
    phase: "WAIT",
    recent: [],
    down: [],
    up: [],
    baseTorso: [],
    pushRun: 0,
    pushFrom: null,
    pushElbow: 0,
    pushoff: false,
    wait: null,
    lastT: null,
    hiddenMs: 0,
    torsoPxRecent: [],
    start: { open: true, samples: [], gaps: [] },
    reps: [],
    valid: 0,
    startKneeDeg: null,
    minTorso: Infinity,
    maxTorso: -Infinity,
    minHip: Infinity,
    maxHip: -Infinity,
    frames: 0,
    dropped: 0,
  };
}

/** The 3-frame median of the last three raw values (the same smoothing for the live and the final count). */
/** @param {SitUpState["recent"]} recent @param {"hip"|"torso"|"knee"} k @returns {number} */
const med3 = (recent, k) => median(recent.map(x => x[k]));

/** @param {number} torso @param {number} hip @param {SitUpThresholds} th @returns {boolean} */
const isFlat = (torso, hip, th) =>
  torso <= th.FLAT_TORSO_MAX_DEG && (hip >= th.FLAT_HIP_MIN_DEG || torso <= th.FLAT_TORSO_SURE_DEG);

/**
 * A copy of `arr` with `v` added, keeping the last `max`.
 * @template T
 * @param {T[]} arr
 * @param {T} v
 * @param {number} max
 * @returns {T[]}
 */
const push = (arr, v, max) => {
  const a = arr.concat([v]);
  return a.length > max ? a.slice(a.length - max) : a;
};

/** @param {unknown} v @returns {v is number} */
const finite = v => typeof v === "number" && Number.isFinite(v);

/** @param {number|null|undefined} v @returns {number|null} */
const orNull = v => (finite(v) ? v : null);

/**
 * The rep that waits for its elbows: they landed in time (it counts), or the wait is over (rule 2c). `down`
 * null: the set ended before either, so the check could not be done.
 * @param {SitUpState} S @param {boolean|null} down
 * @returns {{state: SitUpState, rep: RepRecord}}
 */
function settleElbows(S, down) {
  const k = /** @type {{n: number}} */ (S.wait).n - 1;
  const r = S.reps[k];
  /** @type {RepRecord} */ const rep = {
    ...r,
    fouls: down === false ? r.fouls.concat(["2c"]) : r.fouls,
    unverified: down === null ? r.unverified.concat(["2c"]) : r.unverified,
  };
  rep.valid = rep.fouls.length === 0 && !rep.incomplete;
  const reps = S.reps.slice();
  reps[k] = rep;
  return { state: { ...S, reps, wait: null, valid: S.valid + (rep.valid ? 1 : 0) }, rep };
}

/**
 * Feed one frame.
 * @param {SitUpState} state
 * @param {SitUpFrame} f
 * @returns {{state: SitUpState, event: null | {type:"rep", rep: RepRecord, valid: number} | {type:"time_up"}}}
 *   event "rep": a rep just finished (fouled or not); "time_up": the window just ended.
 */
export function stepSitUpCount(state, f) {
  if (state.done || !finite(f.t)) return { state, event: null };
  // The window ends on the clock, not on whether the athlete is in view: a frame with no usable pose still ends
  // the set.
  if (state.goMs !== null && f.t > state.goMs + state.windowSec * 1000 + TIME_EPS_MS)
    return { state: { ...state, done: true }, event: { type: "time_up" } };
  if (f.postureOk === false || !finite(f.torsoDeg) || !finite(f.hipDeg)) {
    // A frame with no usable pose inside the window is counted, so a set that was mostly out of view can be
    // flagged (SITUP_FRAMES_MISSING).
    return {
      state: state.goMs !== null && f.t >= state.goMs ? { ...state, dropped: state.dropped + 1 } : state,
      event: null,
    };
  }
  const th = state.th;
  const goMs = state.goMs === null ? f.t : state.goMs;
  const recent = push(state.recent, { hip: f.hipDeg, torso: f.torsoDeg, knee: finite(f.kneeDeg) ? f.kneeDeg : 90 }, 3);
  const base = { ...state, goMs, recent };
  if (f.t < goMs) return { state: base, event: null }; // before "go": nothing counts, and a rep begun now is ignored

  const hip = med3(recent, "hip");
  const torso = med3(recent, "torso");
  const knee = med3(recent, "knee");
  const torsoPxRecent = finite(f.torsoPx) ? push(state.torsoPxRecent, f.torsoPx, REF_SAMPLES) : state.torsoPxRecent;
  const medTorsoPx = Math.max(MIN_TORSO_PX, torsoPxRecent.length ? median(torsoPxRecent) : 120);
  // The elbow's height above the floor line (the heel or ankle line, not the elbow's own resting height), as a
  // share of the torso length. A hidden elbow or no floor line gives null.
  const elbowH = finite(f.elbowY) && finite(f.floorY) ? (f.floorY - f.elbowY) / medTorsoPx : null;
  const g = {
    t: f.t,
    hip,
    torso,
    knee,
    elbowKnee: orNull(f.elbowKnee),
    wristEar: orNull(f.wristEar),
    elbowH,
    elbowFwd: orNull(f.elbowFwd),
  };
  let S = /** @type {SitUpState} */ ({
    ...base,
    lastT: f.t,
    hiddenMs: Math.max(state.hiddenMs, f.t - (state.lastT === null || state.lastT < goMs ? goMs : state.lastT)),
    frames: state.frames + 1,
    minTorso: Math.min(state.minTorso, torso),
    maxTorso: Math.max(state.maxTorso, torso),
    minHip: Math.min(state.minHip, hip),
    maxHip: Math.max(state.maxHip, hip),
    torsoPxRecent,
    // the heel-to-buttocks readings of the first reps (the heel and the buttocks do not move during a set)
    start:
      state.reps.length < state.th.GAP_REPS && finite(f.heelButtockPx)
        ? { ...state.start, gaps: push(state.start.gaps, f.heelButtockPx, REF_SAMPLES) }
        : state.start,
  });
  const flat = isFlat(torso, hip, th);
  const heel = { seen: f.heelSeen === true, leg: finite(f.legPx) && f.legPx > 0 ? f.legPx : null };

  if (S.phase === "WAIT") {
    if (!flat) return { state: S, event: null };
    return {
      state: {
        ...S,
        phase: "DOWN",
        down: [g],
        up: [],
        baseTorso: [torso],
        pushRun: 0,
        pushoff: false,
        start: { open: true, samples: [heel], gaps: S.start.gaps },
        startKneeDeg: S.startKneeDeg === null ? knee : S.startKneeDeg,
      },
      event: null,
    };
  }

  if (S.phase === "DOWN") {
    /** @type {{type: "rep", rep: RepRecord, valid: number}|null} */ let settled = null;
    if (S.wait) {
      // the elbows of the rep just done: on the floor now, or too late (the next rise has begun, or the time is over)
      const landed = elbowH !== null && elbowH <= th.ELBOW_FLAT_TOLERANCE_RATIO;
      if (landed || !flat || f.t > S.wait.until) {
        const q = settleElbows(S, landed);
        S = q.state;
        settled = { type: "rep", rep: q.rep, valid: q.state.valid };
      }
    }
    // An aborted rise (the athlete went up a little and lay back down) must not leave its elbow movement behind:
    // it would be read as a push-off on the next good rep. Lying flat again clears the rise tracking.
    if (flat) {
      return {
        state: {
          ...S,
          down: S.down.concat([g]),
          baseTorso: push(S.baseTorso, torso, REF_SAMPLES),
          pushRun: 0,
          pushFrom: null,
          pushElbow: 0,
          pushoff: false,
          start: S.start.open ? { ...S.start, samples: push(S.start.samples, heel, REF_SAMPLES) } : S.start,
        },
        event: settled,
      };
    }
    // 2b push-off (owner reading of 8 Dec): the torso has risen PUSHOFF_TORSO_RISE_DEG above this rep's own flat
    // angle while the elbow is still within the floor tolerance of the heel line. A frame where the elbow is not
    // seen says nothing either way (it neither adds to the run nor ends it).
    let { pushRun, pushFrom, pushElbow, pushoff } = S;
    const rise = torso - (S.baseTorso.length ? median(S.baseTorso) : torso);
    if (rise >= th.PUSHOFF_TORSO_RISE_DEG && elbowH !== null) {
      pushRun = elbowH <= th.ELBOW_FLAT_TOLERANCE_RATIO ? pushRun + 1 : 0;
      if (pushRun === 1) {
        const b = S.down[S.down.length - 1];
        pushFrom =
          b && b.elbowH !== null && b.elbowH <= th.ELBOW_FLAT_TOLERANCE_RATIO && torso - b.torso >= th.PUSHOFF_SPAN_DEG
            ? b.torso
            : torso;
        pushElbow = elbowH;
      }
      if (
        pushRun >= th.PUSHOFF_MIN_FRAMES &&
        pushFrom !== null &&
        torso - pushFrom >= th.PUSHOFF_SPAN_DEG &&
        elbowH - pushElbow <=
          th.PUSHOFF_ELBOW_SHARE * (Math.sin((torso * Math.PI) / 180) - Math.sin((pushFrom * Math.PI) / 180))
      )
        pushoff = true;
    } else if (rise < th.PUSHOFF_TORSO_RISE_DEG) pushRun = 0; // the run must be in a row: a dip under the rise ends it
    const start = S.start.open ? { ...S.start, open: false } : S.start;
    if (torso >= th.TOP_TORSO_MIN_DEG && hip <= th.TOP_HIP_MAX_DEG)
      return {
        state: { ...S, phase: "UP", down: S.down.concat([g]), up: [g], pushRun, pushFrom, pushElbow, pushoff, start },
        event: settled,
      };
    return { state: { ...S, down: S.down.concat([g]), pushRun, pushFrom, pushElbow, pushoff, start }, event: settled };
  }

  // phase UP: the rep ends when the athlete is flat again
  const up = S.up.concat([g]);
  if (!flat) return { state: { ...S, up }, event: null };
  const { rep, elbowsUp } = judgeRep(S, up, g);
  const reps = S.reps.concat([rep]);
  const next = {
    ...S,
    reps,
    phase: /** @type {const} */ ("DOWN"),
    down: [g],
    up: [],
    baseTorso: [torso],
    pushRun: 0,
    pushFrom: null,
    pushElbow: 0,
    pushoff: false,
  };
  // The elbows are not down yet: the rep is told when they land, or when they did not (settleElbows)
  if (elbowsUp)
    return { state: { ...next, wait: { n: reps.length, until: f.t + th.ELBOW_LAND_WAIT_MS } }, event: null };
  return {
    state: { ...next, valid: S.valid + (rep.valid ? 1 : 0) },
    event: { type: "rep", rep, valid: S.valid + (rep.valid ? 1 : 0) },
  };
}

/**
 * Decide one finished rep from the frames since the athlete was last flat. Pure. A check whose landmark was not
 * seen well enough is not decided: its rule is listed in `unverified` and the rep counts (amber with a reason
 * in the result); a clear violation is a foul.
 * @param {SitUpState} S
 * @param {SitUpSample[]} up
 * @param {SitUpSample} last the frame that ended the rep
 * @returns {{rep: RepRecord, elbowsUp: boolean}} elbowsUp: the elbows were not on the floor yet, which is
 *   judged a moment later
 */
function judgeRep(S, up, last) {
  const th = S.th;
  const frames = S.down.concat(up);
  /** @type {string[]} */
  const fouls = [];
  const unverified = [];
  /** Enough of `list` has the reading? @param {unknown[]} seen @param {unknown[]} of @returns {boolean} */
  const covered = (seen, of) => of.length > 0 && seen.length / of.length >= th.MIN_LANDMARK_SHARE;
  // 2a: the wrist and the ear in enough of the rep's frames, then the 80th percentile of their distance (the
  // median would miss a hand off the neck for under half the rep).
  const we = frames.map(x => x.wristEar).filter(finite);
  if (!covered(we, frames)) unverified.push("2a");
  else if (pct(we, th.WRIST_EAR_PERCENTILE) > th.WRIST_EAR_MAX_RATIO) fouls.push("2a");
  const flatDeg = Math.min(...S.down.map(x => x.torso));
  const curlDeg = Math.max(...up.map(x => x.torso));
  if (curlDeg - flatDeg < th.MIN_CURL_RANGE_DEG) fouls.push("2b-partial");
  // 2b: three readings, each needing its own landmark in enough of the frames where the athlete is off the floor.
  const moving = frames.filter(x => !isFlat(x.torso, x.hip, th));
  const heightSeen = moving.filter(x => x.elbowH !== null);
  const fwd = moving.map(x => x.elbowFwd).filter(finite);
  const ek = up.map(x => x.elbowKnee).filter(finite);
  let unverified2b = false;
  if (covered(heightSeen, moving)) {
    if (S.pushoff) fouls.push("2b-pushoff");
  } else unverified2b = true;
  if (covered(fwd, moving)) {
    if (Math.max(...fwd) < th.ELBOW_FORWARD_MIN_RATIO) fouls.push("2b-forward");
  } else unverified2b = true;
  if (unverified2b) unverified.push("2b");
  // Incomplete rep (owner decision of 8 Dec): the elbows never came within ELBOW_KNEE_MAX_RATIO of the knees. The
  // definition of a sit-up, not a 2b foul: the rep is not counted.
  let incomplete = false;
  if (covered(ek, up)) incomplete = Math.min(...ek) > th.ELBOW_KNEE_MAX_RATIO;
  else unverified.push("incomplete");
  // 2c: the elbow's lowest height above the floor line in the last END_ELBOW_WINDOW_MS of the rep.
  const endH = frames
    .filter(x => x.t >= last.t - th.END_ELBOW_WINDOW_MS && x.elbowH !== null)
    .map(x => /** @type {number} */ (x.elbowH));
  let elbowsUp = false;
  if (!endH.length) unverified.push("2c");
  else elbowsUp = Math.min(...endH) > th.ELBOW_FLAT_TOLERANCE_RATIO;
  const kneeDeg = pct(
    frames.map(x => x.knee),
    0.85,
  );
  return {
    rep: {
      n: S.reps.length + 1,
      valid: fouls.length === 0 && !incomplete,
      tMs: last.t,
      fouls,
      incomplete,
      unverified,
      kneeDeg,
      flatDeg,
      curlDeg,
    },
    elbowsUp,
  };
}

/**
 * The rule a foul label belongs to, as the handbook numbers it: "2a", "2b" (for 2b-pushoff, 2b-partial,
 * 2b-knees) or "2c". K-9.13, K-9.15 and K-9.14.
 * @param {string} label
 * @returns {string}
 */
export const ruleOf = label => label.slice(0, 2);

/**
 * The words for a list of foul labels, in the language the page is in now (the live flash on the canvas). The
 * stored result keeps the codes instead.
 * @param {string[]} labels @returns {string}
 */
export function foulText(labels) {
  const lang = currentLang();
  const rule = lang === "hi" ? "नियम" : "Rule";
  return labels.map(l => `${rule} ${ruleOf(l)}: ${renderReason(reason(foulCode(l)), lang)}`).join(" · ");
}

/**
 * Why a rep that did not count did not count, in the language the page is in now (the live flash): the rule
 * fouls, or "incomplete sit-up" (which is no rule).
 * @param {{fouls: string[], incomplete?: boolean}} rep @returns {string}
 */
export function notCountedText(rep) {
  return rep.fouls.length
    ? foulText(rep.fouls)
    : renderReason(reason("INCOMPLETE_REP"), currentLang() === "hi" ? "hi" : "en");
}

/**
 * @typedef {Object} SitUpScale How far one pixel is, for the heel check. A tape or a reference gives `cmPerPx`;
 *   the athlete's measured height gives `refHeightCm` (the leg is LEG_SEGMENT_SHARE of it): the athlete's
 *   MEASURED height of this session (src/tests/shared/measuredHeight.js; a typed or age-table height is not a scale).
 *   With neither, the heel check is amber (no scale).
 * @property {number|null} [cmPerPx]
 * @property {number|null} [refHeightCm]
 */

/**
 * The catalogue part that names a check in the report (the stored audit line holds codes, never the internal
 * label).
 */
/** @type {Readonly<Record<string, string>>} */
const CHECK_CODE = Object.freeze({
  "2a": "SITUP_CHECK_2A",
  "2b": "SITUP_CHECK_2B",
  "2c": "SITUP_CHECK_2C",
  incomplete: "SITUP_CHECK_INCOMPLETE",
});

/**
 * The heel check at the start: the distance of the heel from the buttocks (the rear of the body outline) along
 * the floor, in cm. Amber, never a foul, never a cancelled rep. Each thing that cannot be found or scaled is
 * its own reason; the hip is never used in place of the buttocks.
 * @param {Pick<SitUpState, "th"|"start">} S
 * @param {SitUpScale|null|undefined} scale
 * @returns {{reason: import("../../scoring/reasons.js").Reason|null}}
 */
export function heelCheck(S, scale) {
  const th = S.th;
  const samples = S.start.samples;
  const seen = samples.filter(x => x.seen);
  if (!samples.length || seen.length / samples.length < th.MIN_LANDMARK_SHARE)
    return { reason: reason("SITUP_HEEL_GAP_UNVERIFIED", { why: "SITUP_WHY_HEEL_HIDDEN" }) };
  const legs = seen.map(x => x.leg).filter(finite);
  const cm =
    scale && finite(scale.cmPerPx) && scale.cmPerPx > 0
      ? scale.cmPerPx
      : scale && finite(scale.refHeightCm) && scale.refHeightCm > 0 && legs.length
        ? (LEG_SEGMENT_SHARE * scale.refHeightCm) / median(legs)
        : null;
  if (cm === null) return { reason: reason("SITUP_HEEL_GAP_UNVERIFIED", { why: "SITUP_WHY_NO_SCALE" }) };
  if (S.start.gaps.length < th.MIN_BUTTOCK_SAMPLES)
    return { reason: reason("SITUP_HEEL_GAP_UNVERIFIED", { why: "SITUP_WHY_NO_BUTTOCK" }) };
  // one decimal: 150 px at 0.2 cm/px is 30.0, not 30.000000000000004
  const gapCm = Number((median(S.start.gaps) * cm).toFixed(1));
  return {
    reason: gapCm > th.HEEL_BUTTOCK_MAX_CM ? reason("SITUP_HEEL_GAP", { gapCm, limit: th.HEEL_BUTTOCK_MAX_CM }) : null,
  };
}

/**
 * The result of a set so far (or at its end), in the shape the report and the sync use (resultSchema 2: codes
 * and numbers, no display text). Confidence: GREEN when every counted rep had bent knees and every rule check
 * could be done; AMBER, with one reason for each thing that could not be checked or was over its limit
 * (KNEE_OVER with the angle, SITUP_HEEL_GAP, SITUP_HEEL_GAP_UNVERIFIED, SITUP_2A/2B/2C_UNVERIFIED,
 * SITUP_FRAMES_MISSING); RED and not valid when no rep counted, with the reason that says why. The counted reps
 * are never reduced by an amber reason.
 * @param {SitUpState} S0
 * @param {{scale?: SitUpScale|null}} [o] the scale for the heel check (none: the heel check is amber)
 * @returns {import("../../shared/types.js").Result & {unit: "reps", kneeDeg: number|null, fouls: number,
 *   incomplete: number}}
 */
export function sitUpResult(S0, o = {}) {
  const S = S0.wait ? settleElbows(S0, null).state : S0; // the set ended before the last elbows landed
  const th = S.th;
  /** @type {import("../../shared/types.js").AuditLine[]} */
  const audit = S.reps.map(r =>
    r.valid
      ? r.unverified.length
        ? {
            code: "REP_VALID_UNVERIFIED",
            params: {
              n: r.n,
              flatDeg: r.flatDeg,
              curlDeg: r.curlDeg,
              kneeDeg: r.kneeDeg,
              rules: r.unverified.map(u => CHECK_CODE[u]),
            },
            valid: true,
          }
        : {
            code: r.kneeDeg > th.KNEE_AMBER_DEG ? "REP_VALID_KNEE_OVER" : "REP_VALID",
            params: { n: r.n, flatDeg: r.flatDeg, curlDeg: r.curlDeg, kneeDeg: r.kneeDeg, limit: th.KNEE_AMBER_DEG },
            valid: true,
          }
      : r.fouls.length
        ? {
            code: "REP_FOUL",
            params: { n: r.n, rule: ruleOf(r.fouls[0]), fouls: r.fouls.map(foulCode) },
            valid: false,
            rule: ruleOf(r.fouls[0]),
          }
        : { code: "REP_INCOMPLETE", params: { n: r.n }, valid: false },
  );
  if (S.phase === "UP" && S.up.length >= MIN_IN_PROGRESS_FRAMES)
    audit.push({ code: "REP_IN_PROGRESS", params: { n: S.reps.length + 1 }, valid: false });
  const fouls = S.reps.filter(r => r.fouls.length > 0).length;
  const incomplete = S.reps.filter(r => r.incomplete && r.fouls.length === 0).length;
  const counted = S.reps.filter(r => r.valid);
  const kneeSamples = counted.map(r => r.kneeDeg);
  if (S.startKneeDeg !== null) kneeSamples.push(S.startKneeDeg);
  const kneeDeg = kneeSamples.length ? Math.max(...kneeSamples) : null;
  if (!counted.length) {
    let why;
    if (!S.frames) why = reason("SITUP_NO_FRAMES");
    else if (
      S.minTorso > th.FLAT_TORSO_MAX_DEG ||
      (S.maxHip < th.FLAT_HIP_MIN_DEG - 2 && S.minTorso > th.FLAT_TORSO_SURE_DEG)
    )
      why = reason("SITUP_NEVER_FLAT", {
        minTorso: S.minTorso,
        maxFlat: th.FLAT_TORSO_MAX_DEG,
        minHip: th.FLAT_HIP_MIN_DEG,
      });
    else if (!S.reps.length)
      why = reason("SITUP_NO_CYCLE", {
        range: S.maxTorso - S.minTorso,
        maxFlat: th.FLAT_TORSO_MAX_DEG,
        minTop: th.TOP_TORSO_MIN_DEG,
      });
    else if (fouls) why = reason("SITUP_ALL_FOULED", { reps: S.reps.length });
    else why = reason("SITUP_ALL_INCOMPLETE", { reps: S.reps.length });
    return {
      valid: false,
      value: null,
      unit: "reps",
      confidence: "RED",
      rejectKind: rejectKindOf(why.code),
      reasons: [why],
      method: null,
      audit: audit.length ? audit : [{ ...why, valid: false }],
      kneeDeg,
      fouls,
      incomplete,
    };
  }
  /** @type {import("../../scoring/reasons.js").Reason[]} */
  const reasons = [];
  if (kneeDeg !== null && kneeDeg > th.KNEE_AMBER_DEG)
    reasons.push(reason("KNEE_OVER", { kneeDeg, limit: th.KNEE_AMBER_DEG }));
  const heel = heelCheck(S, o.scale);
  if (heel.reason) reasons.push(heel.reason);
  for (const rule of ["2a", "2b", "2c", "incomplete"]) {
    const n = counted.filter(r => r.unverified.includes(rule)).length;
    if (!n) continue;
    reasons.push(
      rule === "incomplete"
        ? reason("SITUP_INCOMPLETE_UNVERIFIED", { reps: n })
        : reason("SITUP_" + rule.toUpperCase() + "_UNVERIFIED", { reps: n, minShare: th.MIN_LANDMARK_SHARE }),
    );
  }
  const total = S.frames + S.dropped;
  if (total > 0 && S.frames / total < th.MIN_USABLE_FRAME_SHARE)
    reasons.push(reason("SITUP_FRAMES_MISSING", { share: S.frames / total, minShare: th.MIN_USABLE_FRAME_SHARE }));
  if (S.hiddenMs > th.OUT_OF_VIEW_MS) reasons.push(reason("SITUP_OUT_OF_VIEW", { sec: S.hiddenMs / 1000 }));
  /** @type {import("../../scoring/confidenceMeter.js").Proof[]} */
  const proof = [
    {
      row: "seen",
      used: Math.max(
        total > 0 ? (1 - S.frames / total) / (1 - th.MIN_USABLE_FRAME_SHARE) : 1,
        S.hiddenMs / th.OUT_OF_VIEW_MS / 2,
      ),
    },
    { row: "second", used: counted.filter(r => r.unverified.length).length / counted.length },
  ];
  return {
    valid: true,
    value: counted.length,
    unit: "reps",
    confidence: reasons.length ? "AMBER" : "GREEN",
    reasons,
    method: reason("METHOD_SITUPS", { windowSec: S.windowSec, counted: counted.length, reps: S.reps.length, kneeDeg }),
    proof,
    audit,
    kneeDeg,
    fouls,
    incomplete,
  };
}

/**
 * Final score from the recorded frames: the same machine, run over all of them.
 * @param {SitUpFrame[]} frames the frames in time order (frames with no usable pose count toward
 *   SITUP_FRAMES_MISSING)
 * @param {number} windowSec
 * @param {number|null} [goMs] time of "go"; null: the first frame
 * @param {{scale?: SitUpScale|null, thresholds?: Record<string, number>}} [o] the scale for the heel check;
 *   thresholds replaced by name (a replay)
 */
export function scoreSitUpFrames(frames, windowSec, goMs = null, o = {}) {
  let S = newSitUpCount({ windowSec, goMs, thresholds: o.thresholds });
  for (const f of frames) S = stepSitUpCount(S, f).state;
  return sitUpResult(S, { scale: o.scale });
}
