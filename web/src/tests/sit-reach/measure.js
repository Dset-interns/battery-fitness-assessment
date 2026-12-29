// Sit and Reach (KHOJ Test 3): the geometry of each rule check and the scorer of one attempt. Pure: no page, no
// clock, no state.
//
// The rule of this module (STEP2 brief, common rule 2): a rule check that cannot be done is never passed silently.
// The result is capped at AMBER with a reason code of src/scoring/reasons.js; a clear violation is rejected with a
// reason; the number is never taken from another landmark without saying so. Every threshold is a named constant
// with its source. The numbers that come from the governing document (the 53 cm scale, the 23 cm heel line, the 2
// s hold, the 30 cm heel gap) are in src/protocol/sitReach.js; the ones below are our own ("invented, tune from
// validation", docs/TUNABLES.md, section "Sit and Reach") unless a comment names a handbook sentence.
import { sitReachRules } from "../../protocol/sitReach.js";
import { SITREACH_MIN_EXCURSION_CM } from "../../scoring/bands.js";
import { reason } from "../../scoring/reasons.js";
import { ceilTo, floorTo, median, medianFilter, pct } from "../../shared/numeric.js";

/**
 * One analysed frame, as evalSitReach in the page makes it. A reading that is `null` (or missing) could not be
 * read in that frame: a landmark was not seen. A check is only "verified" when enough frames of the hold carry
 * a reading.
 * @typedef {Object} SitReachFrame
 * @property {number} t ms
 * @property {number} reachCm fingertip past the toes, along the leg
 * @property {number} kneeDeg the smaller knee angle
 * @property {number} [trunkDeg]
 * @property {number} [handLegRatio]
 * @property {boolean} [kneeUp]
 * @property {number} [heelOffsetCm] toe past the heel, along the leg
 * @property {string} [tipSource] "mask": the fingertip was seen on the body outline; "estimated": worked out
 *   from the hand (src/tests/sit-reach/fingertip.js)
 * @property {string} [scaleMode]
 * @property {number|null} [handAsymmetryCm] the two wrists along the leg axis (null: not both seen)
 * @property {number|null} [fingertipOffsetCm] the two index fingertips along the leg axis (null: not both seen)
 * @property {number|null} [palmTiltRatio] thumb-to-little-finger height over hand length (null: not seen)
 * @property {number|null} [footElevationDeg] the foot above the floor line, 90 = toes straight up (null: heel
 *   or toe not seen)
 * @property {number|null} [heelGapCm] the two heels in the picture, in cm (null: the second heel is not seen)
 * @property {boolean} [otherKneeSeen] the knee of the far leg was seen
 * @property {boolean} [heelLineSeen] the heel and the toe landmarks were seen (the zero reference is not the
 *   ankle)
 */

// ---- Limits of the existing checks, moved unchanged from index.html (they were inline numbers). All invented:
// TUNABLES.md "Sit and Reach". ----
/** A frame counts as a reach when the fingertip is past this share of the hip-to-ankle line. */
export const SITREACH_REACH_MIN_LEG_RATIO = 0.68;

/** ... the trunk is bent to at most this many degrees. */
export const SITREACH_REACH_MAX_TRUNK_DEG = 78;

/** ... and the reach is at least this many cm past the toes. */
export const SITREACH_REACH_MIN_CM = -18.0;

/** Fewer reaching frames than this is "no reach". */
export const SITREACH_MIN_REACH_FRAMES = 5;

/** The 2 s hold: the 10th-to-90th percentile spread of the held reach may be at most this many cm. */
export const SITREACH_HOLD_SPREAD_CM = 3.5;

/** The 2 s hold: no gap between two frames longer than this. */
export const SITREACH_HOLD_MAX_GAP_MS = 400;

/**
 * The live loop (auto-stop) finds the hold with a spread this much looser than the scorer, because live values
 * are not smoothed.
 */
export const SITREACH_LIVE_HOLD_SPREAD_CM = SITREACH_HOLD_SPREAD_CM + 1.0;

/** Knees: the held window must stay at or above this angle (straight). */
export const SITREACH_KNEE_STRAIGHT_DEG = 165;

/** Knees: no reaching frame may go under this angle. */
export const SITREACH_KNEE_REACH_MIN_DEG = 162;

/** Knees: at most this share of the held window may be "knee up" or bent. */
export const SITREACH_KNEE_FOUL_SHARE = 0.15;

/**
 * Knees: at most this share of the reaching frames may be under SITREACH_KNEE_REACH_MIN_DEG. Sustained
 * evidence: a bend rejects only when it lasts for this share of the reach, never on one noisy frame (owner
 * decision 11 Dec, rule 2a: a straight leg read about 150 degrees once and the attempt was rejected). A dip
 * that does not last is amber SITREACH_KNEE_DIP. Invented, tune from the calibration day (docs/TUNABLES.md).
 */
export const SITREACH_KNEE_REACH_FOUL_SHARE = 0.15;

/** Hands: the two wrists may be at most this many cm apart along the leg (a one-arm reach is a foul). */
export const SITREACH_WRIST_MAX_CM = 5.0;

/** A check needs at least this many readings in the hold before it counts at all (the old two-hand check used 3). */
export const SITREACH_MIN_CHECK_FRAMES = 3;

// ---- New in job sitreach. All invented ("tune from validation") unless a source is named. ----
/**
 * A landmark used by one of the new checks (heel, toe, thumb, little finger, index tip, the far knee) must be
 * seen at least this well.
 */
export const SITREACH_LM_MIN_VIS = 0.5;

/** A check is "verified" when at least this share of the frames of the hold carry a reading of it. */
export const SITREACH_MIN_CHECK_SHARE = 0.5;

/** Toes: the foot must stand at least this many degrees above the floor line to be read as "pointing upwards". */
export const TOES_UP_MIN_DEG = 55;

/**
 * Toes: a foot lower than this many degrees above the floor (flat or pointing down) is clearly not "toes
 * pointing upwards": rejected.
 */
export const TOES_NOT_UP_BELOW_DEG = 35;

/**
 * Heels: the gap seen in the picture may exceed the handbook's 30 cm by this share before it is rejected. A
 * side view can only under-read the gap, so this rejects only a clear case.
 */
export const HEEL_GAP_TOLERANCE_RATIO = 0.5;

/**
 * Fingertips: the two index fingertips may be at most this many cm apart along the leg ("fingertips aligned").
 * Same number as the old wrist rule.
 */
export const SITREACH_FINGERTIP_MAX_CM = 5.0;

/** Palms: a thumb-to-little-finger height of up to this share of the hand length reads as "palms downwards". */
export const PALM_TILT_OK_MAX = 0.15;

/**
 * Palms: from this share a hand on its edge would be rejected. Off (never reached) until validation numbers
 * exist: the thumb and little-finger points are noisy and a false reject costs the athlete an attempt (owner
 * decision 8 Dec, senior review m1). Above the OK limit the reading is amber, never red. A flat hand palm down
 * and palm up both read about 0 from the side, so palm up is not separable (docs/Known_Issues.md KI-013). Tune
 * from validation.
 */
export const PALM_TILT_REJECT_AT = Infinity;

/** Bounce: a swing back and forward of at least this many cm counts (smaller is noise of the landmarks). */
export const BOUNCE_MIN_AMPLITUDE_CM = 3.0;

/** Bounce: one swing (top to top) is a bounce when it takes at most this many ms. */
export const BOUNCE_MAX_CYCLE_MS = 1000;

/** Bounce: this many swings is "bouncing"; one hesitation is not. */
export const BOUNCE_MIN_CYCLES = 2;

/**
 * Sudden movement: forward speed over a window of SUDDEN_WINDOW_MS above this is a jerk. A slow reach of 27 cm
 * in 3 s is 9 cm/s.
 */
export const SUDDEN_MAX_SPEED_CM_S = 75;

/** Sudden movement: the speed is measured over at least this many ms. */
export const SUDDEN_WINDOW_MS = 250;

/**
 * Bounce and jerk can only be told apart at this frame rate or above. For the older reading from the side only;
 * the reading from pictures measures no motion.
 */
/**
 * With more than this between two pictures (ms) the reach is smoothed over 3 of them, not 5, so that a bounce
 * is not smoothed away (virtual tests, 27 Dec 2026). Own design.
 */
export const SITREACH_SMOOTH_SLOW_MS = 45;

/** The fingertip must be seen (not estimated) in this share of the hold for green. Own design. */
export const SITREACH_TIP_MIN_SHARE = 0.5;

export const MOTION_MIN_FPS = 8;

// ---- Geometry of one frame (px, y down; u = unit vector of the leg from the hip to the ankle) ----

/** @typedef {{x: number, y: number}} Pt */

/**
 * How far the foot stands above the floor line: 90 when the toes point straight up, 0 when the foot lies flat,
 * negative when the toes point down. The sign of u does not matter (the athlete may face either way).
 * @param {Pt} heel @param {Pt} toe @param {Pt} u
 * @returns {number} degrees, -90 to 90
 */
export function footElevationDeg(heel, toe, u) {
  let ux = -u.y;
  let uy = u.x; // perpendicular to the leg; make it point up the picture (y down)
  if (uy > 0) {
    ux = -ux;
    uy = -uy;
  }
  const fx = toe.x - heel.x;
  const fy = toe.y - heel.y;
  const up = fx * ux + fy * uy;
  const along = Math.abs(fx * u.x + fy * u.y);
  return (Math.atan2(up, along) * 180) / Math.PI;
}

/**
 * The distance between the two heels in the picture, in cm.
 * @param {Pt} a
 * @param {Pt} b
 * @param {number} cmPerPx
 * @returns {number}
 */
export function heelGapCm(a, b, cmPerPx) {
  return Math.hypot(a.x - b.x, a.y - b.y) * cmPerPx;
}

/**
 * How far apart two points are along the leg axis, in cm.
 * @param {Pt} a
 * @param {Pt} b
 * @param {Pt} u
 * @param {number} cmPerPx
 * @returns {number}
 */
export function fingertipOffsetCm(a, b, u, cmPerPx) {
  return Math.abs((a.x - b.x) * u.x + (a.y - b.y) * u.y) * cmPerPx;
}

/**
 * The height of the thumb over the little finger (up the picture, across the leg) as a share of the hand
 * length. A hand lying palm down seen from the side has the thumb and the little finger at the same height
 * (about 0); a hand on its edge has the thumb above (about the width of the hand over its length). A hand palm
 * up reads about 0 as well, so palm up cannot be told from palm down in a side view. Null when there is no hand
 * length to compare with.
 * @param {Pt} thumb @param {Pt} pinky @param {Pt} wrist @param {Pt} indexTip @param {Pt} u
 * @returns {number|null}
 */
export function palmTiltRatio(thumb, pinky, wrist, indexTip, u) {
  const handLen = Math.hypot(indexTip.x - wrist.x, indexTip.y - wrist.y);
  if (handLen < 1e-6) return null;
  const nx = -u.y;
  const ny = u.x; // across the leg
  return Math.abs((thumb.x - pinky.x) * nx + (thumb.y - pinky.y) * ny) / handLen;
}

// ---- The reach over time ----

/**
 * The farthest steady hold: a run of usable frames lasting at least holdMs whose 10th-to-90th percentile spread
 * is within tolCm and with no gap over SITREACH_HOLD_MAX_GAP_MS. Its value is the median reach of the run.
 * (Moved unchanged from index.html.)
 * @param {number[]} t ms @param {number[]} v reach in cm @param {boolean[]} use frames that may count
 * @param {number} [holdMs] @param {number} [tolCm]
 * @returns {{value: number, i0: number, i1: number, holdMs: number}|null}
 */
export function sitReachBestHold(t, v, use, holdMs = sitReachRules().holdMs, tolCm = SITREACH_HOLD_SPREAD_CM) {
  /** @type {{value: number, i0: number, i1: number, holdMs: number}|null} */
  let best = null;
  for (let i = 0; i < v.length; i++) {
    if (!use[i]) continue;
    let j = i;
    while (j + 1 < v.length && use[j + 1] && t[j + 1] - t[j] <= SITREACH_HOLD_MAX_GAP_MS && t[j] - t[i] < holdMs) j++;
    if (t[j] - t[i] < holdMs) continue;
    const w = v.slice(i, j + 1).sort((a, b) => a - b);
    const lo = w[Math.floor(0.1 * (w.length - 1))];
    const hi = w[Math.ceil(0.9 * (w.length - 1))];
    if (hi - lo > tolCm) continue;
    const med = w[Math.floor(w.length / 2)];
    if (!best || med > best.value) best = { value: med, i0: i, i1: j, holdMs: t[j] - t[i] };
  }
  return best;
}

/**
 * The turning points of a series that are at least `amp` apart (a zig-zag filter): small wobbles are not
 * turning points.
 * @param {number[]} r @param {number} amp
 * @returns {{i: number, kind: "max"|"min"}[]}
 */
function turningPoints(r, amp) {
  /** @type {{i: number, kind: "max"|"min"}[]} */
  const out = [];
  if (r.length < 2) return out;
  let dir = 0;
  let hi = 0;
  let lo = 0;
  let ext = 0;
  for (let i = 1; i < r.length; i++) {
    if (dir === 0) {
      if (r[i] > r[hi]) hi = i;
      if (r[i] < r[lo]) lo = i;
      if (r[i] - r[lo] >= amp) {
        out.push({ i: lo, kind: "min" });
        dir = 1;
        ext = i;
      } else if (r[hi] - r[i] >= amp) {
        out.push({ i: hi, kind: "max" });
        dir = -1;
        ext = i;
      }
    } else if (dir === 1) {
      if (r[i] > r[ext]) ext = i;
      else if (r[ext] - r[i] >= amp) {
        out.push({ i: ext, kind: "max" });
        dir = -1;
        ext = i;
      }
    } else {
      if (r[i] < r[ext]) ext = i;
      else if (r[i] - r[ext] >= amp) {
        out.push({ i: ext, kind: "min" });
        dir = 1;
        ext = i;
      }
    }
  }
  if (dir !== 0) out.push({ i: ext, kind: dir === 1 ? "max" : "min" });
  return out;
}

/**
 * Bounces in a reach series: a swing back by at least `amp` and forward again, top to top within `maxCycleMs`.
 * @param {number[]} t ms @param {number[]} r cm
 * @param {number} [amp] @param {number} [maxCycleMs]
 * @returns {{cycles: number}}
 */
export function countBounces(t, r, amp = BOUNCE_MIN_AMPLITUDE_CM, maxCycleMs = BOUNCE_MAX_CYCLE_MS) {
  const p = turningPoints(r, amp);
  let cycles = 0;
  for (let k = 0; k + 2 < p.length; k++) {
    if (
      p[k].kind === "max" &&
      p[k + 1].kind === "min" &&
      p[k + 2].kind === "max" &&
      t[p[k + 2].i] - t[p[k].i] <= maxCycleMs
    )
      cycles++;
  }
  return { cycles };
}

/**
 * The fastest forward movement of the reach, in cm per second, over windows of at least `windowMs`. Negative or
 * 0 when it only goes back or stays.
 * @param {number[]} t ms @param {number[]} r cm @param {number} [windowMs]
 * @returns {number}
 */
export function peakForwardSpeed(t, r, windowMs = SUDDEN_WINDOW_MS) {
  let best = -Infinity;
  let j = 0;
  for (let i = 0; i < r.length - 1; i++) {
    if (j <= i) j = i + 1;
    while (j < r.length && t[j] - t[i] < windowMs) j++;
    if (j >= r.length) break;
    best = Math.max(best, ((r[j] - r[i]) * 1000) / (t[j] - t[i]));
  }
  return Number.isFinite(best) ? best : 0;
}

// ---- The scorer ----

/**
 * @typedef {Object} SitReachContext
 * @property {boolean} hasReference the scale was set from a tapped reference of known length (not assumed from
 *   the athlete's height)
 * @property {number} zeroMarkCm the tape mark the page says lies on the heel line (the handbook's 23)
 * @property {import("../../protocol/sitReach.js").SitReachRules} rules
 * @property {boolean} [setupConfirmed] the assessor confirmed the V position and the heel gap, which a side
 *   view cannot see
 */

/**
 * @typedef {{reject: {code: string, params?: Record<string, unknown>}}} SitReachRejected
 * @typedef {{value: number, confidence: "GREEN"|"AMBER", reasons: import("../../scoring/reasons.js").Reason[],
 *   method: import("../../scoring/reasons.js").Reason, audit: Array<import("../../scoring/reasons.js").Reason &
 *   {valid: boolean}>, proof?: import("../../scoring/confidenceMeter.js").Proof[]}} SitReachScored
 */

/** @param {unknown} x @returns {x is number} */
const num = x => typeof x === "number" && Number.isFinite(x);

/**
 * The readings of one check over the frames of the hold.
 * @param {SitReachFrame[]} frames the frames of the hold @param {(f: SitReachFrame) => number|null|undefined} get
 * @returns {{values: number[], share: number, enough: boolean, median: number|null}}
 */
export function readings(frames, get) {
  const values = frames.map(get).filter(num);
  const share = frames.length ? values.length / frames.length : 0;
  return {
    values,
    share,
    enough: values.length >= SITREACH_MIN_CHECK_FRAMES && share >= SITREACH_MIN_CHECK_SHARE,
    median: values.length ? median(values) : null,
  };
}

/**
 * Score one Sit and Reach attempt from its analysed frames.
 * @param {SitReachFrame[]} ok the frames with a usable posture
 * @param {SitReachContext} ctx
 * @returns {SitReachRejected | SitReachScored}
 */
export function scoreSitReach(ok, ctx) {
  const { rules, hasReference } = ctx;
  /** @param {string} code @param {Record<string, unknown>} [params] @returns {SitReachRejected} */
  const reject = (code, params) => ({ reject: params ? { code, params } : { code } });

  const gapsMs = [];
  for (let i = 1; i < ok.length; i++) gapsMs.push(ok[i].t - ok[i - 1].t);
  // the same time, not the same number of pictures: five at 15 a second wiped a bounce out
  const smooth = gapsMs.length && median(gapsMs) > SITREACH_SMOOTH_SLOW_MS ? 3 : 5;
  const rAll = medianFilter(
    ok.map(f => f.reachCm),
    smooth,
  );
  const kneeSm = medianFilter(
    ok.map(f => f.kneeDeg),
    3,
  );
  const trunkSm = medianFilter(
    ok.map(f => f.trunkDeg ?? 65),
    3,
  );
  const startReach = Math.max(-35.0, pct(rAll, 0.12));
  const peakReachAll = pct(rAll, 0.88);
  const excursion = Math.min(45.0, Math.max(0.0, peakReachAll - startReach));

  const reachingIndices = [];
  for (let i = 0; i < ok.length; i++) {
    if (
      (ok[i].handLegRatio ?? 0.85) >= SITREACH_REACH_MIN_LEG_RATIO &&
      rAll[i] >= SITREACH_REACH_MIN_CM &&
      trunkSm[i] <= SITREACH_REACH_MAX_TRUNK_DEG
    )
      reachingIndices.push(i);
  }
  if (reachingIndices.length < SITREACH_MIN_REACH_FRAMES || peakReachAll < SITREACH_REACH_MIN_CM)
    return reject("SITREACH_NO_REACH");
  if (excursion < SITREACH_MIN_EXCURSION_CM)
    return reject("SITREACH_SITTING_STILL", { minCm: SITREACH_MIN_EXCURSION_CM });

  // KHOJ Test 3 step 6: reach and HOLD for 2 s. The farthest steady 2 s hold among the reaching frames; the knees
  // are checked during it.
  const isReachIdx = new Array(ok.length).fill(false);
  reachingIndices.forEach(i => {
    isReachIdx[i] = true;
  });
  const hold = sitReachBestHold(
    ok.map(f => f.t),
    rAll,
    isReachIdx,
    rules.holdMs,
  );
  if (!hold) return reject("SITREACH_HOLD_NOT_HELD");
  const holdIdx = [];
  for (let i = hold.i0; i <= hold.i1; i++) holdIdx.push(i);
  const held = holdIdx.map(i => ok[i]);

  // Knees (KHOJ Test 3 step 3: "Both knees must remain fully extended"). SUSTAINED evidence only: the share of
  // frames that are bent, not the lowest frame (rule 2a, 11 Dec). A bend rejects when it lasts through more than
  // SITREACH_KNEE_FOUL_SHARE of the held window ("knee up" or under 165) or more than
  // SITREACH_KNEE_REACH_FOUL_SHARE of the reaching frames (under 162). A dip that does not last is not a foul but
  // is not silent either: amber SITREACH_KNEE_DIP with the angle and the share (below).
  const kneeBadShare =
    holdIdx.filter(i => ok[i].kneeUp || kneeSm[i] < SITREACH_KNEE_STRAIGHT_DEG).length / holdIdx.length;
  const reachBadShare =
    reachingIndices.filter(i => kneeSm[i] < SITREACH_KNEE_REACH_MIN_DEG).length / reachingIndices.length;
  if (kneeBadShare > SITREACH_KNEE_FOUL_SHARE || reachBadShare > SITREACH_KNEE_REACH_FOUL_SHARE) {
    // a sustained angle, not the single lowest frame: the 10th percentile of the reach or of the hold, whichever
    // is lower (so the number shown is under the limit that was broken)
    return reject("SITREACH_KNEES", {
      kneeDeg: Math.min(
        pct(
          reachingIndices.map(i => kneeSm[i]),
          0.1,
        ),
        pct(
          holdIdx.map(i => kneeSm[i]),
          0.1,
        ),
      ),
    });
  }
  const minKnee = Math.min(...reachingIndices.map(i => kneeSm[i]), ...holdIdx.map(i => kneeSm[i]));
  const kneeDipShare = Math.max(
    reachBadShare,
    kneeBadShare,
    holdIdx.filter(i => kneeSm[i] < SITREACH_KNEE_STRAIGHT_DEG).length / holdIdx.length,
  );
  const kneeDip =
    minKnee < SITREACH_KNEE_STRAIGHT_DEG && kneeDipShare > 0
      ? { kneeDeg: Math.round(minKnee), share: Number(kneeDipShare.toFixed(3)) }
      : null;

  // Hands (step 4): the two wrists together, then the fingertips aligned, then the palms down.
  const wrists = readings(held, f => f.handAsymmetryCm);
  if (wrists.enough && /** @type {number} */ (wrists.median) > SITREACH_WRIST_MAX_CM)
    return reject("SITREACH_UNEVEN_REACH", { offsetCm: /** @type {number} */ (wrists.median) });
  const tips = readings(held, f => f.fingertipOffsetCm);
  if (tips.enough && hasReference && /** @type {number} */ (tips.median) > SITREACH_FINGERTIP_MAX_CM) {
    return reject("SITREACH_FINGERTIPS_NOT_ALIGNED", {
      offsetCm: ceilTo(/** @type {number} */ (tips.median), 1),
      maxCm: SITREACH_FINGERTIP_MAX_CM,
    });
  }
  const palms = readings(held, f => f.palmTiltRatio);
  if (palms.enough && /** @type {number} */ (palms.median) >= PALM_TILT_REJECT_AT)
    return reject("SITREACH_PALMS_NOT_DOWN", {
      tilt: floorTo(/** @type {number} */ (palms.median), 2),
      limit: PALM_TILT_REJECT_AT,
    });

  // Toes up (step 3).
  const feet = readings(held, f => f.footElevationDeg);
  if (feet.enough && /** @type {number} */ (feet.median) < TOES_NOT_UP_BELOW_DEG)
    return reject("SITREACH_TOES_NOT_UP", {
      deg: floorTo(/** @type {number} */ (feet.median), 0),
      minDeg: TOES_NOT_UP_BELOW_DEG,
    });

  // Heels about 30 cm apart (step 1). A side view sees at most a part of the gap, so a gap beyond the limit in the
  // picture is a clear violation; a smaller one proves nothing.
  const gaps = readings(held, f => f.heelGapCm);
  const gapLimit = rules.heelGapCm * (1 + HEEL_GAP_TOLERANCE_RATIO);
  if (gaps.enough && hasReference && /** @type {number} */ (gaps.median) > gapLimit)
    return reject("SITREACH_HEELS_TOO_WIDE", {
      gapCm: floorTo(/** @type {number} */ (gaps.median), 1),
      maxCm: gapLimit,
    });

  // Bouncing and sudden movement (steps 5 and 6), from the first reaching frame to the end of the hold.
  const seg = [];
  for (let i = reachingIndices[0]; i <= hold.i1; i++) seg.push(i);
  const segT = seg.map(i => ok[i].t);
  const segR = seg.map(i => rAll[i]);
  const dts = [];
  for (let i = 1; i < ok.length; i++) dts.push(ok[i].t - ok[i - 1].t);
  const fps = dts.length ? 1000 / Math.max(1, median(dts)) : 0;
  const motionReadable = fps >= MOTION_MIN_FPS && seg.length >= SITREACH_MIN_REACH_FRAMES;
  let bounceCycles = 0;
  let peakSpeed = 0;
  if (motionReadable) {
    bounceCycles = countBounces(segT, segR).cycles;
    if (bounceCycles >= BOUNCE_MIN_CYCLES)
      return reject("SITREACH_BOUNCING", { cycles: bounceCycles, minCycles: BOUNCE_MIN_CYCLES });
    peakSpeed = peakForwardSpeed(segT, segR);
    if (peakSpeed > SUDDEN_MAX_SPEED_CM_S)
      return reject("SITREACH_JERKY", { speed: ceilTo(peakSpeed, 0), maxSpeed: SUDDEN_MAX_SPEED_CM_S });
  }

  // The reading: the tape mark on the heel line, plus the farthest steady reach, plus the toe-to-heel offset (the
  // reach is measured from the toes).
  const zero = num(ctx.zeroMarkCm) ? ctx.zeroMarkCm : rules.heelLineCm;
  const heelOff = median(held.map(f => f.heelOffsetCm || 0));
  const raw = zero + hold.value + heelOff;
  const value = Math.min(rules.scaleEndCm, raw);

  /** @type {import("../../scoring/reasons.js").Reason[]} */
  const reasons = [];
  if (!hasReference) reasons.push(reason("SITREACH_NO_REFERENCE"));
  if (zero !== rules.heelLineCm)
    reasons.push(reason("SITREACH_ZERO_MARK_CHANGED", { markCm: zero, handbookCm: rules.heelLineCm }));
  if (raw > rules.scaleEndCm)
    reasons.push(reason("SITREACH_ABOVE_TAPE_END", { cm: ceilTo(raw, 1), maxCm: rules.scaleEndCm }));
  if (raw < rules.scaleStartCm)
    reasons.push(reason("SITREACH_BELOW_TAPE_START", { cm: floorTo(raw, 1), minCm: rules.scaleStartCm }));
  if (kneeDip) reasons.push(reason("SITREACH_KNEE_DIP", { ...kneeDip, minDeg: SITREACH_KNEE_STRAIGHT_DEG }));
  const heelLine = readings(held, f => (f.heelLineSeen ? 1 : null));
  if (!heelLine.enough)
    reasons.push(reason("SITREACH_HEEL_LINE_UNVERIFIED", { seen: heelLine.share, minShare: SITREACH_MIN_CHECK_SHARE }));
  const otherKnee = readings(held, f => (f.otherKneeSeen ? 1 : null));
  if (!otherKnee.enough)
    reasons.push(reason("SITREACH_KNEE_UNVERIFIED", { seen: otherKnee.share, minShare: SITREACH_MIN_CHECK_SHARE }));
  // both wrists (the "one hand over the other, or side by side" check) and the fingertips must be read: either one
  // missing is amber
  if (!wrists.enough || !tips.enough)
    reasons.push(
      reason("SITREACH_HANDS_UNVERIFIED", {
        seen: Math.min(wrists.share, tips.share),
        minShare: SITREACH_MIN_CHECK_SHARE,
      }),
    );
  if (!(palms.enough && /** @type {number} */ (palms.median) <= PALM_TILT_OK_MAX))
    reasons.push(
      reason("SITREACH_PALMS_UNVERIFIED", {
        tilt: palms.median === null ? null : ceilTo(palms.median, 2),
        okMax: PALM_TILT_OK_MAX,
      }),
    );
  if (!(feet.enough && /** @type {number} */ (feet.median) >= TOES_UP_MIN_DEG))
    reasons.push(
      reason("SITREACH_TOES_UNVERIFIED", {
        deg: feet.median === null ? null : floorTo(feet.median, 0),
        minDeg: TOES_UP_MIN_DEG,
      }),
    );
  const tipShare = held.filter(f => f.tipSource !== "estimated").length / held.length;
  if (tipShare < SITREACH_TIP_MIN_SHARE) reasons.push(reason("SITREACH_TIP_ESTIMATED", { share: 1 - tipShare }));
  /** @type {import("../../scoring/confidenceMeter.js").Proof[]} */
  const proof = [{ row: "seen", used: 1 - tipShare }];
  if (wrists.enough) proof.push({ row: "second", used: /** @type {number} */ (wrists.median) / SITREACH_WRIST_MAX_CM });
  if (!ctx.setupConfirmed)
    reasons.push(
      reason("SITREACH_V_HEEL_GAP_UNVERIFIED", {
        gapCm: gaps.median === null ? null : floorTo(gaps.median, 0),
        targetCm: rules.heelGapCm,
      }),
    );
  if (!motionReadable)
    reasons.push(reason("SITREACH_MOTION_UNVERIFIED", { fps: floorTo(fps, 1), minFps: MOTION_MIN_FPS }));

  const rounded = Number(value.toFixed(1)) + 0; // + 0 turns a -0 into 0
  /** @type {SitReachScored["audit"]} */
  const audit = [
    {
      code: "AUDIT_SITREACH",
      params: { score: rounded, excursion, holdSec: hold.holdMs / 1000, kneeDeg: Math.round(minKnee) },
      valid: true,
    },
    {
      code: "AUDIT_SITREACH_CHECKS",
      valid: true,
      params: {
        footDeg: feet.median === null ? null : Number(feet.median.toFixed(0)),
        heelGapCm: gaps.median === null ? null : Number(gaps.median.toFixed(0)),
        fingertipCm: tips.median === null ? null : Number(tips.median.toFixed(1)),
        palmTilt: palms.median === null ? null : Number(palms.median.toFixed(2)),
        bounceCycles: motionReadable ? bounceCycles : null,
        peakSpeed: motionReadable ? Number(peakSpeed.toFixed(0)) : null,
      },
    },
  ];
  if (ctx.setupConfirmed) audit.push({ code: "AUDIT_SITREACH_SETUP_CONFIRMED", valid: true });

  return {
    value: rounded,
    confidence: reasons.length ? "AMBER" : "GREEN",
    reasons,
    method: reason(held[0].scaleMode === "Rung 1/2 Ruler" ? "METHOD_SIT_REACH_RULER" : "METHOD_SIT_REACH_SEGMENT", {
      score: rounded,
    }),
    proof,
    audit,
  };
}

// ---- The reading from the pictures (src/tests/sit-reach/handAndHeels.js), 27 Dec 2026: no tape, no scale. ----

/**
 * Heels wider apart than this (cm) are said, wider than the second is a foul: a wide margin round the
 * handbook's "about 30". Own design.
 */
export const PICTURE_GAP_WIDE_CM = 45;
export const PICTURE_GAP_FOUL_CM = 60;

/**
 * The pictures of the hold may differ by this much, the feet may move by this much from sitting to reaching,
 * one hand may be ahead of the other by this much (cm). The feet: read 0.6 to 3.2 cm apart in five holds in
 * which they stayed (28 Dec 2026, one person), and the score uses their place during the hold, not before. Own
 * design.
 */
export const PICTURE_SPREAD_CM = 2;
export const PICTURE_FEET_CM = 5;
export const PICTURE_HANDS_CM = 3;

/** Why nothing could be read, as the reason code of the rejection. */
const UNREAD = Object.freeze({
  size: "SITREACH_STAND_NOT_READ",
  sit: "SITREACH_SIT_NOT_READ",
  heels: "SITREACH_HEELS_NOT_READ",
  hand: "SITREACH_HAND_NOT_READ",
  turned: "SITREACH_TURNED",
  moved: "SITREACH_PHONE_MOVED",
});

/**
 * Score an attempt read from the pictures. The phone faces the soles: bent knees cannot be told from there, so
 * the assessor watches them and says so (setupConfirmed); without it the result is amber.
 * @param {{ok: true, cm: number, spreadCm: number, gapCm: number, unevenCm: number, feetMovedCm: number|null,
 *   seen: number, of: number}|{ok: false, why: keyof typeof UNREAD}} pic
 * @param {{rules: import("../../protocol/sitReach.js").SitReachRules, heightMeasured: boolean, tiltKnown:
 *   boolean, setupConfirmed?: boolean, holdMs: number}} ctx
 * @returns {SitReachRejected | SitReachScored}
 */
export function scoreReachPicture(pic, { rules, heightMeasured, tiltKnown, setupConfirmed, holdMs }) {
  if (!pic.ok) return { reject: { code: UNREAD[pic.why] } };
  if (pic.gapCm > PICTURE_GAP_FOUL_CM)
    return {
      reject: { code: "SITREACH_HEELS_TOO_WIDE", params: { gapCm: floorTo(pic.gapCm, 0), maxCm: PICTURE_GAP_FOUL_CM } },
    };
  const raw = rules.heelLineCm + pic.cm;
  const value = Number(Math.min(rules.scaleEndCm, raw).toFixed(1)) + 0;
  const reasons = /** @type {import("../../scoring/reasons.js").Reason[]} */ ([]);
  const say = (/** @type {string} */ c, /** @type {Record<string, unknown>} */ q = {}) => {
    reasons.push(reason(c, q));
  };
  if (!heightMeasured) say("SITREACH_NO_REFERENCE");
  if (!tiltKnown) say("PHONE_TILT_UNKNOWN");
  if (pic.spreadCm > PICTURE_SPREAD_CM)
    say("SITREACH_PICTURES_DIFFER", { cm: ceilTo(pic.spreadCm, 1), maxCm: PICTURE_SPREAD_CM });
  if (pic.feetMovedCm !== null && pic.feetMovedCm > PICTURE_FEET_CM)
    say("SITREACH_FEET_MOVED", { cm: ceilTo(pic.feetMovedCm, 1), maxCm: PICTURE_FEET_CM });
  if (pic.unevenCm > PICTURE_HANDS_CM)
    say("SITREACH_HANDS_UNEVEN", { cm: ceilTo(pic.unevenCm, 1), maxCm: PICTURE_HANDS_CM });
  if (pic.gapCm > PICTURE_GAP_WIDE_CM)
    say("SITREACH_HEELS_WIDE", { gapCm: Math.round(pic.gapCm), targetCm: rules.heelGapCm });
  if (raw > rules.scaleEndCm) say("SITREACH_ABOVE_TAPE_END", { cm: ceilTo(raw, 1), maxCm: rules.scaleEndCm });
  if (raw < rules.scaleStartCm) say("SITREACH_BELOW_TAPE_START", { cm: floorTo(raw, 1), minCm: rules.scaleStartCm });
  if (!setupConfirmed) say("SITREACH_NOT_WATCHED");
  const audit = /** @type {SitReachScored["audit"]} */ ([
    {
      code: "AUDIT_SITREACH_PICTURE",
      valid: true,
      params: {
        score: value,
        cm: Number(pic.cm.toFixed(1)) + 0,
        gapCm: Math.round(pic.gapCm),
        holdSec: Number((holdMs / 1000).toFixed(1)),
      },
    },
  ]);
  if (setupConfirmed) audit.push({ code: "AUDIT_SITREACH_WATCHED", valid: true });
  return {
    value,
    confidence: reasons.length ? "AMBER" : "GREEN",
    reasons,
    method: reason("METHOD_SIT_REACH_PICTURE", { score: value }),
    audit,
    proof: [
      { row: "seen", used: 1 - pic.seen / Math.max(1, pic.of) },
      { row: "second", used: Math.max(pic.spreadCm / PICTURE_SPREAD_CM, (pic.feetMovedCm ?? 0) / PICTURE_FEET_CM) },
    ],
  };
}
