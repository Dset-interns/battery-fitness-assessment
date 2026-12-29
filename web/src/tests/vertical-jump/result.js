// Standing vertical jump, one recording: the number and its band from the frames that passed the checks
// (src/tests/vertical-jump/frame.js). Moved from the vertical jump part of computeAttemptResultCore in
// web/index.html with nothing changed: same thresholds, reasons and audit. This is the live scoring;
// the clip that is read again after the recording (src/tests/vertical-jump/read.js) replaces it when that works. Score
// = jump reach - standing reach (handbook Test 4, ruling C21), read at the raised fingertip. The jump
// itself is found in src/tests/vertical-jump/jumpsInFrames.js.
import { VJ_CROSS_MAX_CM, VJ_CROSS_MIN_CM, crossCheckAgrees } from "../../scoring/bands.js";
import { reason } from "../../scoring/reasons.js";
import { ceilTo } from "../../shared/numeric.js";
import { airStretches, bodyOf, readStretch } from "./jumpsInFrames.js";
import { VJ_HEEL_RAISE_MAX_CM, sideOnShare } from "./measure.js";

/**
 * Why no jump could be counted, the most telling first. VJ_PHONE_MOVED is not the athlete's fault: technical, it uses
 * no
 * attempt, like VJ_MOVED_TOWARD_CAMERA and VJ_NO_STANDING_REACH; VJ_RUNUP is a rule foul and does
 * (src/protocol/rejections.js).
 */
const MISSES = [
  "VJ_PHONE_MOVED",
  "VJ_MOVED_TOWARD_CAMERA",
  "VJ_RUNUP",
  "VJ_NO_STANDING_REACH",
  "VJ_TIP_NOT_VISIBLE",
  "VJ_REACH_NOT_ABOVE",
];

/**
 * @param {Array<Record<string, any>>} ok the frames that passed the checks, in order
 * @param {{calib: {cmPerPx: number}|null|undefined, refHeightCm: number, refHeightReason: {code: string,
 *   params?: Record<string, any>}, heelsDownChecked: boolean}} ctx calib: the scale in force (null: the scale
 *   comes from the athlete's height, and the result is amber with refHeightReason) heelsDownChecked: the active
 *   rules judge the heels at the standing reach (src/protocol/jumpRules.js)
 * @returns {{reject: string, params?: Record<string, any>} | Record<string, any>} {reject: code} when nothing
 *   can be counted (the page turns it into a rejection)
 */
export function jumpAttemptResult(ok, { calib, refHeightCm, refHeightReason, heelsDownChecked }) {
  const body = bodyOf(ok, calib, refHeightCm);
  const read = airStretches(body).map(j => readStretch(body, j));
  const candidates = read.flatMap(r => (r && "jump" in r ? [r.jump] : []));
  if (!candidates.length) {
    const misses = read.map(r => (r && "miss" in r ? r.miss : null));
    return { reject: MISSES.find(code => misses.includes(code)) ?? "VJ_NO_JUMP" };
  }

  // KHOJ Test 4, "without raising heels": a candidate whose standing reach was taken with the heels clearly raised
  // (over VJ_HEEL_RAISE_MAX_CM) is not counted. The attempt is then a technical rejection VJ_HEELS_RAISED (no
  // attempt used, owner decision 9 Dec). Heels not seen stays amber (VJ_HEELS_NOT_SEEN).
  const heelsChecked = heelsDownChecked;
  const eligible = heelsChecked ? candidates.filter(c => c.heels.status !== "raised") : candidates;
  if (!eligible.length) {
    const worst = candidates.reduce((a, b) => (b.heels.raiseCm > a.heels.raiseCm ? b : a), candidates[0]);
    return {
      reject: "VJ_HEELS_RAISED",
      params: { cm: Number(worst.heels.raiseCm.toFixed(1)), maxCm: VJ_HEEL_RAISE_MAX_CM },
    };
  }
  const best = eligible.reduce((a, b) => (b.jumpCm > a.jumpCm ? b : a), eligible[0]);
  // Engineering guard (not a handbook rule): if the fingertip rise and the ankle lift disagree a lot, a landmark
  // is likely off.
  const crossOk = crossCheckAgrees(best.crossDiffCm);
  const side = sideOnShare(ok); // green needs the athlete side-on to the wall for most of the recording
  // Why it is amber: the three conditions of the band. Without a tape reference the scale comes from the athlete's
  // height (KI-006).
  const whyAmber = [];
  if (!calib) whyAmber.push(refHeightReason);
  if (!crossOk) whyAmber.push(reason("CROSS_CHECK_DISAGREE"));
  if (!side.ok) whyAmber.push(reason("NOT_SIDE_ON", { share: side.share }));
  if (heelsDownChecked) {
    if (best.heels.status === "unverified") whyAmber.push(reason("VJ_HEELS_NOT_SEEN"));
  }
  if (!best.arm.verified) whyAmber.push(reason("VJ_ARM_NOT_VERIFIED"));
  if (best.noDip) whyAmber.push(reason("VJ_NO_DIP_SEEN"));
  if (best.standUnsure) whyAmber.push(reason("VJ_STANDING_REACH_UNSURE"));
  if (best.sizePct !== null) whyAmber.push(reason("VJ_SIZE_CHANGED_UNSURE", { pct: ceilTo(best.sizePct, 1) }));
  return {
    valid: true,
    value: Number(best.jumpCm.toFixed(1)),
    unit: "cm",
    confidence: calib && crossOk && side.ok && whyAmber.length === 0 ? "GREEN" : "AMBER",
    reasons: whyAmber,
    proof: [
      {
        row: "second",
        used: best.crossDiffCm > 0 ? best.crossDiffCm / VJ_CROSS_MAX_CM : best.crossDiffCm / VJ_CROSS_MIN_CM,
      },
      { row: "rules", used: best.movedUsed },
    ],
    method: reason("METHOD_VJUMP", {
      jumpCm: Number(best.jumpCm.toFixed(1)),
      ankleCm: best.footClearanceCm,
      flightMs: best.flightSec * 1000,
    }),
    audit: candidates.map((c, idx) => ({
      code: "AUDIT_JUMP",
      params: {
        n: idx + 1,
        jumpCm: c.jumpCm,
        ankleCm: c.footClearanceCm,
        hipCm: c.hipRiseCm,
        shCm: c.shRiseCm,
        flightMs: c.flightSec * 1000,
      },
      valid: true,
    })),
  };
}
