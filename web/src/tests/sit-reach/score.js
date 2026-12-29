// Sit and reach, read frame by frame from the side: the rules in their order, and the result.
import { SITREACH_MIN_EXCURSION_CM } from "../../scoring/bands.js";
import { reason } from "../../scoring/reasons.js";
import { ceilTo, floorTo, median, medianFilter, pct } from "../../shared/numeric.js";
import { countBounces, peakForwardSpeed, sitReachBestHold } from "./checks.js";
import {
  BOUNCE_MIN_CYCLES,
  HEEL_GAP_TOLERANCE_RATIO,
  MOTION_MIN_FPS,
  PALM_TILT_OK_MAX,
  PALM_TILT_REJECT_AT,
  SITREACH_FINGERTIP_MAX_CM,
  SITREACH_KNEE_FOUL_SHARE,
  SITREACH_KNEE_REACH_FOUL_SHARE,
  SITREACH_KNEE_REACH_MIN_DEG,
  SITREACH_KNEE_STRAIGHT_DEG,
  SITREACH_MIN_CHECK_SHARE,
  SITREACH_MIN_REACH_FRAMES,
  SITREACH_REACH_MAX_TRUNK_DEG,
  SITREACH_REACH_MIN_CM,
  SITREACH_REACH_MIN_LEG_RATIO,
  SITREACH_SMOOTH_SLOW_MS,
  SITREACH_TIP_MIN_SHARE,
  SITREACH_WRIST_MAX_CM,
  SUDDEN_MAX_SPEED_CM_S,
  TOES_NOT_UP_BELOW_DEG,
  TOES_UP_MIN_DEG,
  readings,
} from "./measure.js";

/** @typedef {import("./measure.js").SitReachFrame} SitReachFrame */
/** @typedef {import("./measure.js").SitReachContext} SitReachContext */
/** @typedef {import("./measure.js").SitReachRejected} SitReachRejected */
/** @typedef {import("./measure.js").SitReachScored} SitReachScored */
/** @typedef {import("../../scoring/reasons.js").Reason} Reason */
/** @typedef {ReturnType<typeof signalsOf>} Signals */
/** @typedef {NonNullable<ReturnType<typeof sitReachBestHold>>} Hold */
/**
 * @typedef {{at: number[], hold: Hold, holdAt: number[], held: SitReachFrame[]}} Reach at: the frames that reach;
 *   holdAt: those of the hold
 */
/** @typedef {ReturnType<typeof readingsOf>} Readings */

/** @param {string} code @param {Record<string, unknown>} [params] @returns {SitReachRejected} */
const reject = (code, params) => ({ reject: params ? { code, params } : { code } });

const gapsOf = (/** @type {SitReachFrame[]} */ ok) => ok.slice(1).map((f, i) => f.t - ok[i].t);

/** The reach, the knee and the trunk over the recording, without single wild frames. @param {SitReachFrame[]} ok */
function signalsOf(ok) {
  const gaps = gapsOf(ok);
  // the same time, not the same number of pictures: five at 15 a second wiped a bounce out
  const smooth = gaps.length && median(gaps) > SITREACH_SMOOTH_SLOW_MS ? 3 : 5;
  const filtered = (/** @type {(f: SitReachFrame) => number} */ get, /** @type {number} */ n) =>
    medianFilter(ok.map(get), n);
  return {
    reach: filtered(f => f.reachCm, smooth),
    knee: filtered(f => f.kneeDeg, 3),
    trunk: filtered(f => f.trunkDeg ?? 65, 3),
  };
}

/**
 * KHOJ Test 3 step 6: reach and HOLD for 2 s. The farthest steady 2 s hold among the reaching frames.
 * @param {SitReachFrame[]} ok @param {Signals} s @param {number} holdMs @returns {SitReachRejected | (Reach &
 *   {excursion: number})}
 */
function findHold(ok, s, holdMs) {
  const start = Math.max(-35.0, pct(s.reach, 0.12));
  const peak = pct(s.reach, 0.88);
  const excursion = Math.min(45.0, Math.max(0.0, peak - start));
  const reaches = ok.map(
    (f, i) =>
      (f.handLegRatio ?? 0.85) >= SITREACH_REACH_MIN_LEG_RATIO &&
      s.reach[i] >= SITREACH_REACH_MIN_CM &&
      s.trunk[i] <= SITREACH_REACH_MAX_TRUNK_DEG,
  );
  const at = ok.map((_, i) => i).filter(i => reaches[i]);
  if (at.length < SITREACH_MIN_REACH_FRAMES || peak < SITREACH_REACH_MIN_CM) return reject("SITREACH_NO_REACH");
  if (excursion < SITREACH_MIN_EXCURSION_CM)
    return reject("SITREACH_SITTING_STILL", { minCm: SITREACH_MIN_EXCURSION_CM });
  const hold = sitReachBestHold(
    ok.map(f => f.t),
    s.reach,
    reaches,
    holdMs,
  );
  if (!hold) return reject("SITREACH_HOLD_NOT_HELD");
  const holdAt = ok.map((_, i) => i).filter(i => i >= hold.i0 && i <= hold.i1);
  return { at, hold, holdAt, held: holdAt.map(i => ok[i]), excursion };
}

/**
 * Knees (KHOJ Test 3 step 3: "Both knees must remain fully extended"). SUSTAINED evidence only: the share of frames
 * that
 * are bent, not the lowest frame (rule 2a, 11 Dec). A bend rejects when it lasts through more than
 * SITREACH_KNEE_FOUL_SHARE of the held window ("knee up" or under 165) or more than SITREACH_KNEE_REACH_FOUL_SHARE of
 * the
 * reaching frames (under 162). A dip that does not last is not a foul but is not silent either: amber SITREACH_KNEE_DIP
 * with the angle and the share.
 * @param {SitReachFrame[]} ok @param {number[]} knee @param {Reach} r
 */
function checkKnees(ok, knee, { at, holdAt }) {
  const share = (/** @type {number[]} */ list, /** @type {(i: number) => boolean} */ bent) =>
    list.filter(bent).length / list.length;
  const under = (/** @type {number} */ deg) => (/** @type {number} */ i) => knee[i] < deg;
  const inHold = share(holdAt, i => !!ok[i].kneeUp || knee[i] < SITREACH_KNEE_STRAIGHT_DEG);
  const inReach = share(at, under(SITREACH_KNEE_REACH_MIN_DEG));
  const angles = (/** @type {number[]} */ list) => list.map(i => knee[i]);
  if (inHold > SITREACH_KNEE_FOUL_SHARE || inReach > SITREACH_KNEE_REACH_FOUL_SHARE)
    // a sustained angle, not the single lowest frame: the 10th percentile of the reach or of the hold, whichever is
    // lower (so the number shown is under the limit that was broken)
    return reject("SITREACH_KNEES", { kneeDeg: Math.min(pct(angles(at), 0.1), pct(angles(holdAt), 0.1)) });
  const lowest = Math.min(...angles(at), ...angles(holdAt));
  const dipShare = Math.max(inReach, inHold, share(holdAt, under(SITREACH_KNEE_STRAIGHT_DEG)));
  const dipped = lowest < SITREACH_KNEE_STRAIGHT_DEG && dipShare > 0;
  return { lowest, dip: dipped ? { kneeDeg: Math.round(lowest), share: Number(dipShare.toFixed(3)) } : null };
}

/** What each check read during the hold. @param {SitReachFrame[]} held */
const readingsOf = held => ({
  wrists: readings(held, f => f.handAsymmetryCm),
  tips: readings(held, f => f.fingertipOffsetCm),
  palms: readings(held, f => f.palmTiltRatio),
  feet: readings(held, f => f.footElevationDeg),
  gaps: readings(held, f => f.heelGapCm),
  heelLine: readings(held, f => (f.heelLineSeen ? 1 : null)),
  otherKnee: readings(held, f => (f.otherKneeSeen ? 1 : null)),
});

/**
 * The middle value when enough frames gave one, else NaN (never over or under a limit).
 * @param {ReturnType<typeof readings>} r
 */
const sure = r => (r.enough && r.median !== null ? r.median : NaN);

/**
 * Hands (step 4): the two wrists together, then the fingertips aligned, then the palms down. Toes up (step 3). Heels
 * about 30 cm apart (step 1): a side view sees at most a part of the gap, so a gap beyond the limit in the picture is a
 * clear violation; a smaller one proves nothing.
 * @param {Readings} r @param {SitReachContext} ctx @returns {SitReachRejected|null}
 */
function checkHandsAndFeet(r, { rules, hasReference }) {
  const wrists = sure(r.wrists);
  if (wrists > SITREACH_WRIST_MAX_CM) return reject("SITREACH_UNEVEN_REACH", { offsetCm: wrists });
  const tips = sure(r.tips);
  if (hasReference && tips > SITREACH_FINGERTIP_MAX_CM)
    return reject("SITREACH_FINGERTIPS_NOT_ALIGNED", { offsetCm: ceilTo(tips, 1), maxCm: SITREACH_FINGERTIP_MAX_CM });
  const palms = sure(r.palms);
  if (palms >= PALM_TILT_REJECT_AT)
    return reject("SITREACH_PALMS_NOT_DOWN", { tilt: floorTo(palms, 2), limit: PALM_TILT_REJECT_AT });
  const feet = sure(r.feet);
  if (feet < TOES_NOT_UP_BELOW_DEG)
    return reject("SITREACH_TOES_NOT_UP", { deg: floorTo(feet, 0), minDeg: TOES_NOT_UP_BELOW_DEG });
  const gap = sure(r.gaps);
  const maxCm = rules.heelGapCm * (1 + HEEL_GAP_TOLERANCE_RATIO);
  if (hasReference && gap > maxCm) return reject("SITREACH_HEELS_TOO_WIDE", { gapCm: floorTo(gap, 1), maxCm });
  return null;
}

/**
 * Bouncing and sudden movement (steps 5 and 6), from the first reaching frame to the end of the hold.
 * @param {SitReachFrame[]} ok @param {number[]} reach @param {Reach} r
 */
function checkMotion(ok, reach, { at, hold }) {
  const gaps = gapsOf(ok);
  const fps = gaps.length ? 1000 / Math.max(1, median(gaps)) : 0;
  const t = ok.slice(at[0], hold.i1 + 1).map(f => f.t);
  const cm = reach.slice(at[0], hold.i1 + 1);
  if (fps < MOTION_MIN_FPS || t.length < SITREACH_MIN_REACH_FRAMES)
    return { fps, readable: false, cycles: null, speed: null };
  const { cycles } = countBounces(t, cm);
  if (cycles >= BOUNCE_MIN_CYCLES) return reject("SITREACH_BOUNCING", { cycles, minCycles: BOUNCE_MIN_CYCLES });
  const speed = peakForwardSpeed(t, cm);
  if (speed > SUDDEN_MAX_SPEED_CM_S)
    return reject("SITREACH_JERKY", { speed: ceilTo(speed, 0), maxSpeed: SUDDEN_MAX_SPEED_CM_S });
  return { fps, readable: true, cycles, speed: Number(speed.toFixed(0)) };
}

/**
 * Amber: the scale, and where on it the reading lies.
 * @param {SitReachContext} ctx
 * @param {number} zero
 * @param {number} raw
 */
function scaleReasons({ rules, hasReference }, zero, raw) {
  const out = /** @type {Reason[]} */ ([]);
  if (!hasReference) out.push(reason("SITREACH_NO_REFERENCE"));
  if (zero !== rules.heelLineCm)
    out.push(reason("SITREACH_ZERO_MARK_CHANGED", { markCm: zero, handbookCm: rules.heelLineCm }));
  if (raw > rules.scaleEndCm)
    out.push(reason("SITREACH_ABOVE_TAPE_END", { cm: ceilTo(raw, 1), maxCm: rules.scaleEndCm }));
  if (raw < rules.scaleStartCm)
    out.push(reason("SITREACH_BELOW_TAPE_START", { cm: floorTo(raw, 1), minCm: rules.scaleStartCm }));
  return out;
}

/** Amber: a check that could not be done, or was not clearly passed. @param {Readings} r */
function checkReasons(r) {
  const out = /** @type {Reason[]} */ ([]);
  const minShare = SITREACH_MIN_CHECK_SHARE;
  const rounded = (/** @type {number|null} */ v, /** @type {(v: number, n: number) => number} */ to, n = 0) =>
    v === null ? null : to(v, n);
  if (!r.heelLine.enough) out.push(reason("SITREACH_HEEL_LINE_UNVERIFIED", { seen: r.heelLine.share, minShare }));
  if (!r.otherKnee.enough) out.push(reason("SITREACH_KNEE_UNVERIFIED", { seen: r.otherKnee.share, minShare }));
  // both wrists (the "one hand over the other, or side by side" check) and the fingertips must be read: either one
  // missing is amber
  if (!r.wrists.enough || !r.tips.enough)
    out.push(reason("SITREACH_HANDS_UNVERIFIED", { seen: Math.min(r.wrists.share, r.tips.share), minShare }));
  if (!(sure(r.palms) <= PALM_TILT_OK_MAX))
    out.push(
      reason("SITREACH_PALMS_UNVERIFIED", { tilt: rounded(r.palms.median, ceilTo, 2), okMax: PALM_TILT_OK_MAX }),
    );
  if (!(sure(r.feet) >= TOES_UP_MIN_DEG))
    out.push(reason("SITREACH_TOES_UNVERIFIED", { deg: rounded(r.feet.median, floorTo), minDeg: TOES_UP_MIN_DEG }));
  return out;
}

/**
 * The detail lines.
 * @param {{score: number, excursion: number, hold: Hold, lowest: number, r: Readings, motion: {cycles:
 *   number|null, speed: number|null}}} o
 */
function auditOf({ score, excursion, hold, lowest, r, motion }) {
  const shown = (/** @type {number|null} */ v, digits = 0) => (v === null ? null : Number(v.toFixed(digits)));
  return /** @type {SitReachScored["audit"]} */ ([
    {
      code: "AUDIT_SITREACH",
      params: { score, excursion, holdSec: hold.holdMs / 1000, kneeDeg: Math.round(lowest) },
      valid: true,
    },
    {
      code: "AUDIT_SITREACH_CHECKS",
      valid: true,
      params: {
        footDeg: shown(r.feet.median),
        heelGapCm: shown(r.gaps.median),
        fingertipCm: shown(r.tips.median, 1),
        palmTilt: shown(r.palms.median, 2),
        bounceCycles: motion.cycles,
        peakSpeed: motion.speed,
      },
    },
  ]);
}

/**
 * Score one Sit and Reach attempt from its analysed frames.
 * @param {SitReachFrame[]} ok the frames with a usable posture
 * @param {SitReachContext} ctx
 * @returns {SitReachRejected | SitReachScored}
 */
export function scoreSitReach(ok, ctx) {
  const { rules } = ctx;
  const signals = signalsOf(ok);
  const reach = findHold(ok, signals, rules.holdMs);
  if ("reject" in reach) return reach;
  const knees = checkKnees(ok, signals.knee, reach);
  if ("reject" in knees) return knees;
  const { held, hold } = reach;
  const r = readingsOf(held);
  const foul = checkHandsAndFeet(r, ctx);
  if (foul) return foul;
  const motion = checkMotion(ok, signals.reach, reach);
  if ("reject" in motion) return motion;

  // The reading: the tape mark on the heel line, plus the farthest steady reach, plus the toe-to-heel offset (the reach
  // is measured from the toes).
  const zero = Number.isFinite(ctx.zeroMarkCm) ? ctx.zeroMarkCm : rules.heelLineCm;
  const raw = zero + hold.value + median(held.map(f => f.heelOffsetCm || 0));
  const score = Number(Math.min(rules.scaleEndCm, raw).toFixed(1)) + 0; // + 0 turns a -0 into 0

  const reasons = scaleReasons(ctx, zero, raw);
  if (knees.dip) reasons.push(reason("SITREACH_KNEE_DIP", { ...knees.dip, minDeg: SITREACH_KNEE_STRAIGHT_DEG }));
  reasons.push(...checkReasons(r));
  const tipShare = held.filter(f => f.tipSource !== "estimated").length / held.length;
  if (tipShare < SITREACH_TIP_MIN_SHARE) reasons.push(reason("SITREACH_TIP_ESTIMATED", { share: 1 - tipShare }));
  if (!ctx.setupConfirmed) {
    const gapCm = r.gaps.median === null ? null : floorTo(r.gaps.median, 0);
    reasons.push(reason("SITREACH_V_HEEL_GAP_UNVERIFIED", { gapCm, targetCm: rules.heelGapCm }));
  }
  if (!motion.readable)
    reasons.push(reason("SITREACH_MOTION_UNVERIFIED", { fps: floorTo(motion.fps, 1), minFps: MOTION_MIN_FPS }));

  /** @type {import("../../scoring/confidenceMeter.js").Proof[]} */
  const proof = [{ row: "seen", used: 1 - tipShare }];
  if (r.wrists.enough) proof.push({ row: "second", used: sure(r.wrists) / SITREACH_WRIST_MAX_CM });
  const audit = auditOf({ score, excursion: reach.excursion, hold, lowest: knees.lowest, r, motion });
  if (ctx.setupConfirmed) audit.push({ code: "AUDIT_SITREACH_SETUP_CONFIRMED", valid: true });
  const ruler = held[0].scaleMode === "Rung 1/2 Ruler";
  return {
    value: score,
    confidence: reasons.length ? "AMBER" : "GREEN",
    reasons,
    method: reason(ruler ? "METHOD_SIT_REACH_RULER" : "METHOD_SIT_REACH_SEGMENT", { score }),
    proof,
    audit,
  };
}
