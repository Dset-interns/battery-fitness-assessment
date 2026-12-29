// Sit and reach: from the three pictures read after the recording to the result.
import { reason } from "../../scoring/reasons.js";
import { ceilTo, floorTo } from "../../shared/numeric.js";

/** @typedef {import("./measure.js").SitReachRejected} SitReachRejected */
/** @typedef {import("./measure.js").SitReachScored} SitReachScored */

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
