// Vertical jump, after the recording: the rules at the standing reach and the landing: heels down, on the spot, arm
// straight.
import { median, pct } from "../../shared/numeric.js";
import {
  JA_ARM_STRAIGHT_DEG,
  JA_DEPTH_AGREE,
  JA_ELBOW_MIN_SHARE,
  JA_FLOOR_AMBER_CM,
  JA_FLOOR_REJECT_CM,
  JA_HEEL_BASE_MIN_FRAMES,
  JA_REACH_MIN_FRAMES,
  JA_STAND_FROM_MS,
  JA_STAND_TO_MS,
  JA_STEP_AMBER_CM,
  JA_STEP_REJECT_CM,
  JA_UPRIGHT_MS,
} from "./analysisLimits.js";
import { VJ_HEEL_RAISE_MAX_CM } from "./measure.js";

/** @typedef {import("./analysis.js").Analysis} Analysis */
/** @typedef {import("./analysis.js").Row} Row */
/** @typedef {import("./analysis.js").Failure} Failure */
/** @typedef {{foot: number, x: number|null}|null} Place where the feet and the hips are, picture pixels */

const r1 = (/** @type {number|null} */ v) => (v === null ? null : Math.round(v * 10) / 10);
const seen = (/** @type {Array<number|null>} */ v) => v.filter(/** @returns {x is number} */ x => x !== null);

/**
 * Heels down at the standing reach (handbook: "without raising heels"). The heel point and the toe point of a flat foot
 * are NOT at the same height in the picture: seen from a phone held higher than the floor, a foot turned a little
 * towards
 * the camera shows its toe lower than its heel. So the heel raise is measured AGAINST THE ATHLETE'S OWN FLAT STANCE,
 * taken
 * from the frames before the arm went up: how much more the heel is above the toe at the standing reach than it was
 * when
 * standing. Without such frames (the recording began with the arm already up) the absolute reading is used, and only a
 * gross one (twice the limit) rejects; anything in between is amber, "could not be checked fairly".
 * @param {Analysis} a @returns {Failure|null}
 */
export function checkHeels({ rows, reach, cm, numbers, reasons }) {
  const heels = seen(reach.map(r => r.heel));
  if (!heels.length) {
    reasons.push({ code: "VJ_HEELS_NOT_SEEN" });
    return null;
  }
  const before = seen(rows.filter(r => r.t < reach[0].t && r.tip === null).map(r => r.heel));
  const flatSeen = before.length >= JA_HEEL_BASE_MIN_FRAMES;
  const raisedCm = (flatSeen ? median(heels) - median(before) : median(heels)) * cm;
  numbers.heelAbsCm = r1(median(heels) * cm);
  numbers.heelCm = r1(raisedCm);
  if (flatSeen) numbers.heelBaseCm = r1(median(before) * cm);
  if (raisedCm > (flatSeen ? 1 : 2) * VJ_HEEL_RAISE_MAX_CM)
    return { code: "VJ_HEELS_RAISED", params: { cm: r1(raisedCm), maxCm: VJ_HEEL_RAISE_MAX_CM } };
  if (raisedCm > VJ_HEEL_RAISE_MAX_CM) reasons.push({ code: "VJ_HEELS_NOT_SEEN" });
  return null;
}

/** @param {Row[]} list @returns {Place} */
function placeOf(list) {
  if (!list.length) return null;
  const x = seen(list.map(r => r.hipX));
  return { foot: median(list.map(r => r.foot)), x: x.length ? median(x) : null };
}

/**
 * The most any two of the three places are apart, cm.
 * @param {Place[]} places
 * @param {"foot"|"x"} key
 * @param {number} cm
 */
function mostApart([p, q, r], key, cm) {
  const apart = [
    [p, q],
    [q, r],
    [p, r],
  ].map(([m, n]) => {
    const u = m && m[key];
    const v = n && n[key];
    return typeof u === "number" && typeof v === "number" ? Math.abs(u - v) * cm : null;
  });
  const known = seen(apart);
  return known.length ? Math.max(...known) : null;
}

/**
 * Toward or away from the phone: a foot on the floor stands lower in the picture the nearer it is, and the whole body
 * is
 * bigger by the same share. When both say the same, it is a drift and not a box. null when it cannot be told.
 * @param {Analysis} a @param {Place} atReach @param {Place} before @param {Place} after
 */
function driftInDepth({ ctx, rows, reach, landT, cm }, atReach, before, after) {
  const lens = ctx.lens;
  if (!lens || !atReach || !before || !after) return null;
  const down = (/** @type {number} */ y) => y - lens.horizonY;
  const base = down(atReach.foot);
  if (!(base > 0) || !(down(after.foot) > 0) || !(down(before.foot) > 0)) return null;
  const size0 = median(reach.map(r => r.body));
  const late = rows.filter(r => r.t >= landT + JA_STAND_TO_MS && r.t <= landT + JA_UPRIGHT_MS).map(r => r.body);
  if (!(size0 > 0) || late.length < JA_REACH_MIN_FRAMES) return null;
  // how much nearer after than at the standing reach, by the feet and by the size of the body
  const byFeet = down(after.foot) / base;
  const bySize = pct(late, 0.75) / size0;
  if (Math.abs(byFeet - bySize) > JA_DEPTH_AGREE) return null;
  // a step before the take-off is not a drift in the air
  if (Math.abs(before.foot - atReach.foot) * cm > JA_FLOOR_AMBER_CM) return null;
  const wallCm = cm * lens.focalPx; // how far the sheet is
  // in the air the distance changes evenly: at the top half of it is done
  return { cm: Math.abs(1 - 1 / byFeet) * wallCm, apexNear: 2 / (1 + 1 / byFeet), horizonY: lens.horizonY };
}

/**
 * On the spot? Where the feet and the hips are at the standing reach, just before the take-off and after the landing. A
 * step sideways, a step toward or away from the phone (the feet stand on another row of the picture) and a box all show
 * here.
 * @param {Analysis} a @returns {Failure|null}
 */
export function checkSpot(a) {
  const { rows, reach, takeT, landT, cm, numbers, reasons } = a;
  const atReach = placeOf(reach);
  const before = placeOf(rows.filter(r => r.t >= takeT - JA_STAND_FROM_MS && r.t <= takeT - JA_STAND_TO_MS));
  const after = placeOf(rows.filter(r => r.t >= landT + JA_STAND_TO_MS && r.t <= landT + JA_STAND_FROM_MS));
  const floorCm = mostApart([atReach, before, after], "foot", cm);
  const stepCm = mostApart([atReach, before, after], "x", cm);
  a.floorCm = floorCm;
  a.stepCm = stepCm;
  numbers.floorCm = r1(floorCm);
  numbers.stepCm = r1(stepCm);
  if (stepCm !== null && stepCm > JA_STEP_REJECT_CM) return { code: "VJ_RUNUP" };
  const drift = driftInDepth(a, atReach, before, after);
  a.drift = drift;
  if (drift) numbers.depthCm = r1(drift.cm);
  if (drift ? drift.cm > JA_STEP_REJECT_CM : floorCm !== null && floorCm > JA_FLOOR_REJECT_CM)
    return { code: "VJ_MOVED_TOWARD_CAMERA" };
  if ((floorCm !== null && floorCm > JA_FLOOR_AMBER_CM) || (stepCm !== null && stepCm > JA_STEP_AMBER_CM)) {
    const movedCm = Math.max((drift ? drift.cm : floorCm) ?? 0, stepCm ?? 0);
    reasons.push({ code: "VJ_MOVED_UNSURE", params: { cm: r1(movedCm) } });
  }
  return null;
}

/**
 * The arm stretched at the standing reach: a bent arm makes the standing reach too low and the jump too high by the
 * same
 * amount.
 * @param {Analysis} a @returns {Failure|null}
 */
export function checkArm({ reach, numbers, reasons }) {
  const elbows = seen(reach.map(r => r.elbow));
  const armDeg = elbows.length >= JA_ELBOW_MIN_SHARE * reach.length ? median(elbows) : null;
  numbers.armDeg = r1(armDeg);
  if (armDeg !== null && armDeg < JA_ARM_STRAIGHT_DEG)
    return { code: "VJ_ARM_BENT", params: { deg: Math.round(armDeg), minDeg: JA_ARM_STRAIGHT_DEG } };
  if (armDeg === null) reasons.push({ code: "VJ_ARM_NOT_VERIFIED" });
  return null;
}
