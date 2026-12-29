// Vertical jump, live: finds the real jumps in the frames. Both ankles, the hips and the shoulders must rise together
// above their own standing level and come back to the same floor. Standing still, a flickering toe point, walking
// back or
// squatting is not a jump.
import { median, medianFilter, pct } from "../../shared/numeric.js";
import {
  VJ_PHONE_POST_MS,
  VJ_PHONE_PRE_MS,
  VJ_SIZE_AMBER_PCT,
  armVerifiedAtStandingReach,
  bodySizeChange,
  dipSeen,
  heelsDownAtStandingReach,
  phoneTiltShift,
} from "./measure.js";
import { findStandingReach } from "./standingReach.js";

/** @typedef {Array<Record<string, any>>} Frames */
/**
 * @typedef {{ok: Frames, foot: number[], hip: number[], hipX: number[], sh: number[], floor: number[], tip: number[],
 *   armUp: boolean[], cmPerPx: number, liftPx: number}} Body the athlete over the recording, smoothed, in picture
 * pixels
 * @typedef {{s: number, e: number}} Stretch the first and the last frame in the air
 * @typedef {{floorY: number, preFloor: number, hipY: number, shY: number, driftCm: number}} Stance
 */

/** The ankles are off the floor from this height, cm, or this share of the shoulder-to-foot size. */
const LIFT_CM = 3.2;
const LIFT_SHARE = 0.026;
/** Shoulder to foot, as a share of the body height. */
const SHOULDER_SHARE = 0.78;
/** An ankle this near to the floor (share of the lift) still stands on it. */
const ON_FLOOR = 1.1;
/** So many frames before and after the jump tell how the athlete stood. */
const STANCE_FRAMES = 25;

/** @param {Frames} ok @param {{cmPerPx: number}|null|undefined} calib @param {number} refHeightCm @returns {Body} */
export function bodyOf(ok, calib, refHeightCm) {
  const smooth = (/** @type {(f: Record<string, any>) => number} */ read) => medianFilter(ok.map(read), 3);
  const foot = smooth(f => f.footY);
  const shFoot = median(ok.map(f => f.shToFootPx));
  const cmPerPx = calib?.cmPerPx || (refHeightCm * SHOULDER_SHARE) / shFoot;
  return {
    ok,
    foot,
    hip: smooth(f => f.hipY),
    hipX: smooth(f => f.hipX ?? 0),
    sh: smooth(f => f.shY),
    // the floor of the 20 frames around, so walking back or forward from the camera is followed
    floor: foot.map((_, i) => pct(foot.slice(Math.max(0, i - 20), Math.min(ok.length, i + 21)), 0.75)),
    tip: ok.map(f => (f.tipY == null ? NaN : f.tipY)),
    armUp: ok.map(f => !!f.armUp),
    cmPerPx,
    liftPx: Math.max(LIFT_CM / cmPerPx, LIFT_SHARE * shFoot),
  };
}

/** The stretches in the air: at least two frames, with ground before and after. @param {Body} b @returns {Stretch[]} */
export function airStretches(b) {
  const n = b.ok.length;
  const out = [];
  let s = -1;
  for (let i = 0; i < n; i++) {
    const inAir = b.foot[i] < b.floor[i] - b.liftPx;
    if (inAir && s < 0) s = i;
    else if (s >= 0 && (!inAir || i === n - 1)) {
      const e = inAir ? i : i - 1;
      if (e - s + 1 >= 2 && s >= 3 && e <= n - 4) out.push({ s, e });
      s = -1;
    }
  }
  return out;
}

/**
 * How the athlete stood before and after. The 25th percentile of the height (the upright position while grounded)
 * leaves
 * out the crouch before the jump and the squat after it, and follows a step back. null when the floor is not the same
 * or
 * the standing was not seen.
 * @param {Body} b @param {Stretch} j @returns {Stance|null}
 */
function stanceAround(b, { s, e }) {
  const n = b.ok.length;
  const preFloor = median(b.foot.slice(Math.max(0, s - 8), s));
  const postFloor = median(b.foot.slice(e + 1, Math.min(n, e + 9)));
  if (Math.abs(preFloor - postFloor) * b.cmPerPx > 6.0) return null;
  const grounded = (/** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ floor) => {
    const at = [];
    for (let k = from; k < to; k++) if (Math.abs(b.foot[k] - floor) <= b.liftPx * ON_FLOOR) at.push(k);
    return at;
  };
  const pre = grounded(Math.max(0, s - STANCE_FRAMES), s, preFloor);
  const post = grounded(e + 1, Math.min(n - 1, e + STANCE_FRAMES) + 1, postFloor);
  if (pre.length < 2 || post.length < 2) return null;
  const upright = (/** @type {number[]} */ v) =>
    Math.min(
      pct(
        pre.map(k => v[k]),
        0.25,
      ),
      pct(
        post.map(k => v[k]),
        0.25,
      ),
    );
  const middle = (/** @type {number[]} */ at) => median(at.map(k => b.hipX[k]));
  return {
    // one floor level for both the airborne threshold and the clearance
    floorY: 0.5 * (preFloor + postFloor),
    preFloor,
    hipY: upright(b.hip),
    shY: upright(b.sh),
    driftCm: Math.abs(middle(post) - middle(pre)) * b.cmPerPx,
  };
}

/**
 * Time in the air, from the moments the ankles pass the lift height (between two frames, by a straight line). null when
 * it is too short or too long for a jump.
 * @param {Body} b @param {Stretch} j @param {number} floorY
 */
function flightOf(b, { s, e }, floorY) {
  const thrY = floorY - b.liftPx;
  const { foot, ok } = b;
  const share = (/** @type {number} */ num, /** @type {number} */ den) =>
    den > 0 ? Math.max(0, Math.min(1, num / den)) : 0.5;
  const up = share(foot[s - 1] - thrY, foot[s - 1] - foot[s]);
  const down = share(thrY - foot[e], foot[e + 1] - foot[e]);
  const tTake = ok[s - 1].t + up * (ok[s].t - ok[s - 1].t);
  const tLand = ok[e].t + down * (ok[e + 1].t - ok[e].t);
  const aboveSec = (tLand - tTake) / 1000.0;
  const flightCm = b.liftPx * b.cmPerPx + 0.125 * 9.81 * aboveSec * aboveSec * 100.0;
  const flightSec = Math.sqrt(Math.max(0, (8.0 * (flightCm / 100.0)) / 9.81));
  return aboveSec >= 0.06 && flightSec <= 0.75 ? flightSec : null;
}

/** The highest place of a body part in the air: one wild frame does not set it. */
const apexOf = (/** @type {number[]} */ smoothed, /** @type {number[]} */ raw) =>
  Math.min(...smoothed, median([...raw].sort((a, b) => a - b).slice(0, 2)));

/**
 * In a real jump the ankles, the hips and the shoulders ALL rise together, above both the standing before and after.
 * null when they do not.
 * @param {Body} b @param {Stretch} j @param {Stance} stance
 */
function riseTogether(b, { s, e }, stance) {
  const air = b.ok.slice(s, e + 1);
  const apex = (/** @type {number[]} */ smoothed, /** @type {string} */ key) =>
    apexOf(
      smoothed.slice(s, e + 1),
      air.map(f => f[key]),
    );
  const footCm = (stance.floorY - apex(b.foot, "footY")) * b.cmPerPx;
  const hipCm = (stance.hipY - apex(b.hip, "hipY")) * b.cmPerPx;
  const shCm = (stance.shY - apex(b.sh, "shY")) * b.cmPerPx;
  const bodyCm = 0.55 * hipCm + 0.45 * shCm;
  const together = Math.min(footCm, hipCm, shCm) >= 3.5 && bodyCm >= 3.8 && footCm >= 3.8;
  return together ? { footCm, hipCm, shCm } : null;
}

/**
 * The median tilt before take-off against after landing (the jump itself jolts the phone for a few frames: rule 2a,
 * phoneTiltShift). A phone that was moved shifts feet, hips, shoulders and fingertip together, exactly like a jump. No
 * tilt data: cannot tell, do not block.
 * @param {Frames} ok @param {Stretch} j
 */
function phoneMovedAround(ok, { s, e }) {
  let a = s;
  while (a > 0 && ok[s].t - ok[a - 1].t <= VJ_PHONE_PRE_MS) a--;
  let b = e;
  while (b < ok.length - 1 && ok[b + 1].t - ok[e].t <= VJ_PHONE_POST_MS) b++;
  return phoneTiltShift(
    ok.slice(a, s).map(f => f.ori),
    ok.slice(e + 1, b + 1).map(f => f.ori),
  ).moved;
}

/**
 * The knee bend before the take-off: the lowest hips in the 1.2 s before, cm.
 * @param {Body} b
 * @param {number} s
 * @param {number} hipY
 */
function dipBefore(b, s, hipY) {
  let k = s;
  while (k > 0 && b.ok[s].t - b.ok[k - 1].t <= 1200) k--;
  return (Math.max(...b.hip.slice(Math.min(k, s - 3), s)) - hipY) * b.cmPerPx;
}

/**
 * The standing reach before the take-off: the fingertip of the raised arm, held still. First with the ankles on the
 * floor. If there is none, a second try without that filter: an athlete on the toes has the ankles up, and the heel
 * check
 * must see that, not turn it into "no standing reach" (a foul). Order of preference: a strict hold, a hold without the
 * ankle filter, the unsure result of either (arm up for most of the time but no strict hold: amber).
 * @param {Body} b @param {number} takeIdx @param {number} floorY
 */
function reachBefore(b, takeIdx, floorY) {
  const search = (/** @type {boolean} */ anyAnkle) =>
    findStandingReach({
      t: b.ok.map(f => f.t),
      pass: b.ok.map(
        (_, k) => b.armUp[k] && isFinite(b.tip[k]) && (anyAnkle || Math.abs(b.foot[k] - floorY) <= b.liftPx * ON_FLOOR),
      ),
      armUp: b.armUp,
      tip: b.tip,
      cmPerPx: b.cmPerPx,
      takeIdx,
    });
  const strict = search(false);
  if (strict.status === "found") return { reach: strict, ankleUp: false };
  const onToes = search(true);
  if (onToes.status === "found" || strict.status !== "unsure") return { reach: onToes, ankleUp: true };
  return { reach: strict, ankleUp: false };
}

/**
 * The heels at the standing reach. The ankles were up there: a reading of "down" contradicts that, so it is not trusted
 * (amber, not seen); "raised" stands.
 * @param {Frames} frames @param {number} cmPerPx @param {boolean} ankleUp @returns {any}
 */
function heelsAtReach(frames, cmPerPx, ankleUp) {
  const heels = heelsDownAtStandingReach(frames, cmPerPx);
  return ankleUp && heels.status === "down" ? { ...heels, status: "unverified" } : heels;
}

/**
 * The two highest fingertips in the air, put together. NaN when it was seen in fewer than three frames.
 * @param {Body} b
 * @param {Stretch} j
 */
function topReach(b, { s, e }) {
  const tips = b.tip.slice(Math.max(0, s - 2), Math.min(b.ok.length - 1, e + 2) + 1).filter(y => isFinite(y));
  return tips.length < 3 ? NaN : median(tips.sort((p, q) => p - q).slice(0, 2));
}

/**
 * One stretch in the air: a jump that can be counted, the code of why it cannot, or null when it is no jump at all.
 * @param {Body} b @param {Stretch} j @returns {{miss: string}|{jump: Record<string, any>}|null}
 */
export function readStretch(b, j) {
  const stance = stanceAround(b, j);
  const flightSec = stance && flightOf(b, j, stance.floorY);
  const rise = stance && flightSec && riseTogether(b, j, stance);
  if (!stance || !flightSec || !rise) return null;
  const { ok, cmPerPx } = b;
  if (phoneMovedAround(ok, j)) return { miss: "VJ_PHONE_MOVED" };
  // Walking toward or away from the camera changes the body's size in the picture; a jump does not. The upright size of
  // each window, a percentile, so a crouch or one bad frame is not a change of size (rule 2a).
  const size = bodySizeChange(
    ok.slice(Math.max(0, j.s - STANCE_FRAMES), j.s).map(f => f.shToFootPx),
    ok.slice(j.e + 1, Math.min(ok.length, j.e + STANCE_FRAMES + 1)).map(f => f.shToFootPx),
  );
  if (size.status === "reject") return { miss: "VJ_MOVED_TOWARD_CAMERA" };
  // SAI Handbook Test IV: on the spot, without shuffling or approach steps (over 30 cm is a foul)
  if (stance.driftCm > 30.0) return { miss: "VJ_RUNUP" };
  const { reach, ankleUp } = reachBefore(b, j.s, stance.preFloor);
  const stand = reach.reach;
  if (!stand) return { miss: "VJ_NO_STANDING_REACH" };
  const topY = topReach(b, j);
  if (Number.isNaN(topY)) return { miss: "VJ_TIP_NOT_VISIBLE" };
  const jumpCm = (stand.y - topY) * cmPerPx; // jump reach - standing reach
  if (jumpCm < 3.5 || jumpCm > 130) return { miss: "VJ_REACH_NOT_ABOVE" };
  const reachFrames = ok.slice(stand.from, stand.to + 1);
  return {
    jump: {
      // between VJ_SIZE_AMBER_PCT and VJ_SIZE_REJECT_PCT: amber VJ_SIZE_CHANGED_UNSURE
      sizePct: size.status === "unsure" ? size.pct : null,
      // the arm was up for most of the time but no strict hold was found: amber VJ_STANDING_REACH_UNSURE
      standUnsure: reach.status === "unsure",
      // KHOJ Test 4 does not ask for a knee dip: scored, amber with VJ_NO_DIP_SEEN (rule 2a, owner 11 Dec)
      noDip: !dipSeen(dipBefore(b, j.s, stance.hipY)),
      heels: heelsAtReach(reachFrames, cmPerPx, ankleUp),
      arm: armVerifiedAtStandingReach(reachFrames),
      // how much of the two "on the spot" limits was used, for the confidence meter
      movedUsed: Math.max(stance.driftCm / 30, Math.abs(size.pct ?? 0) / VJ_SIZE_AMBER_PCT),
      jumpCm,
      footClearanceCm: rise.footCm,
      hipRiseCm: rise.hipCm,
      shRiseCm: rise.shCm,
      flightSec,
      // cross-check only: the lift at the ankles should be of the same order as the fingertip rise
      crossDiffCm: jumpCm - rise.footCm,
    },
  };
}
