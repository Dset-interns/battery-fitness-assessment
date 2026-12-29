// Sit-ups: from the finished count to the result, with the heel check and the reasons.
import { foulCode, reason, rejectKindOf, renderReason } from "../../scoring/reasons.js";
import { currentLang } from "../../shared/i18n.js";
import { median } from "../../shared/numeric.js";
import { finite, newSitUpCount, settleElbows, stepSitUpCount } from "./counter.js";
import { LEG_SEGMENT_SHARE } from "./limits.js";

/** @typedef {import("./counter.js").SitUpFrame} SitUpFrame */
/** @typedef {import("./counter.js").SitUpState} SitUpState */
/** @typedef {import("./counter.js").SitUpScale} SitUpScale */

/** How many recent samples the running references (flat torso angle, torso length, start heel samples) use. */
export const REF_SAMPLES = 30;

/** A rep that is still going up at the stop is reported only when at least this many of its frames were seen. */
const MIN_IN_PROGRESS_FRAMES = 4;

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
