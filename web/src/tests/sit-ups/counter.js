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
// K-9.16 a foul voids that sit-up only; the others still count. Owner answer of 30 Nov (docs/requirements U-ANS.16,
// U-ANS.17): a knee angle over 90 degrees is shown amber with the measured angle and NEVER cancels a rep.
//
// "Can't verify, so AMBER with a reason" (STEP2 brief, common rule 2): when a rule check cannot be done (the
// wrist, the elbow, the floor line or the heel is not seen, there is no scale, too few frames) the reps still
// count, the result is capped at AMBER and carries a reason code that names the rule. A landmark that is not seen
// is never replaced by another one (no shoulder for a hidden elbow). A clear violation is a foul for that rep.
import { median, pct } from "../../shared/numeric.js";
import { REF_SAMPLES } from "./countResult.js";
import { MIN_TORSO_PX, resolveThresholds } from "./limits.js";

/**
 * A frame exactly on the end of the window is inside it: this much (ms) is allowed for the rounding of adding
 * times, so the same set gives the same count whenever it started.
 */
const TIME_EPS_MS = 1e-6;

/** @typedef {{ -readonly [K in keyof typeof import("./limits.js").SITUP_THRESHOLDS]: number }} SitUpThresholds */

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
export const finite = v => typeof v === "number" && Number.isFinite(v);

/** @param {number|null|undefined} v @returns {number|null} */
const orNull = v => (finite(v) ? v : null);

/**
 * The rep that waits for its elbows: they landed in time (it counts), or the wait is over (rule 2c). `down`
 * null: the set ended before either, so the check could not be done.
 * @param {SitUpState} S @param {boolean|null} down
 * @returns {{state: SitUpState, rep: RepRecord}}
 */
export function settleElbows(S, down) {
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
 * @typedef {Object} SitUpScale How far one pixel is, for the heel check. A tape or a reference gives `cmPerPx`;
 *   the athlete's measured height gives `refHeightCm` (the leg is LEG_SEGMENT_SHARE of it): the athlete's
 *   MEASURED height of this session (src/tests/shared/measuredHeight.js; a typed or age-table height is not a scale).
 *   With neither, the heel check is amber (no scale).
 * @property {number|null} [cmPerPx]
 * @property {number|null} [refHeightCm]
 */
