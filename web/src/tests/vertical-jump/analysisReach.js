// Vertical jump, after the recording: the jump, the standing reach before it, and how much the picture shook.
import { median, medianFilter, pct } from "../../shared/numeric.js";
import {
  JA_ALIGN_MIN_SHARE,
  JA_FLOOR_WINDOW_MS,
  JA_LIFT_CM,
  JA_MAX_AIR_MS,
  JA_MIN_AIR_MS,
  JA_REACH_BAND_CM,
  JA_REACH_LOOKBACK_MS,
  JA_REACH_MIN_FRAMES,
  JA_REACH_SURE_SHARE,
  JA_SHAKE_AMBER_PX,
  JA_SHAKE_JUMP_PAD_MS,
  JA_SHAKE_OK_PX,
  JA_SHAKE_REACH_MS,
  JA_TILT_MAX_DEG,
} from "./analysisLimits.js";
import { STANDING_REACH_MAX_DRIFT_CM } from "./standingReach.js";

/** @typedef {import("./analysis.js").Analysis} Analysis */
/** @typedef {import("./analysis.js").Row} Row */
/** @typedef {import("./analysis.js").Failure} Failure */

const tenth = (/** @type {number} */ v) => Math.round(v * 10) / 10;
const hundredth = (/** @type {number} */ v) => Math.round(v * 100) / 100;

/**
 * The frames in which the near side of the body was read; the camera's own shake is taken out.
 * @param {import("./analysis.js").Frame[]} frames
 * @returns {Row[]}
 */
export function rowsOf(frames) {
  return frames
    .filter(f => f.s.present && f.s.footY !== null)
    .map(f => ({
      t: f.t,
      hipX: f.s.hipX ?? null,
      elbow: f.s.elbowDeg ?? null,
      near: f.s.handNear ?? null,
      arm: f.s.armPx ?? null,
      tip: f.s.armUp && f.s.tipY !== null ? f.s.tipY - (f.camY || 0) : null,
      foot: /** @type {number} */ (f.s.footY) - (f.camY || 0),
      heel: f.s.heelRaisePx,
      side: f.s.sideOn,
      body: f.s.bodyPx || 0,
      cam: f.camY || 0,
      camOk: f.camOk !== false,
    }));
}

/**
 * The stretches with both ankles in the air.
 * @param {Analysis} a
 * @returns {Array<{a: number, b: number, lift: number}>}
 */
function airRuns({ rows, cm }) {
  const foot = medianFilter(
    rows.map(r => r.foot),
    3,
  );
  const bodyPx = median(rows.map(r => r.body).filter(b => b > 0)) || 1;
  const thr = Math.max(JA_LIFT_CM / cm, 0.026 * bodyPx);
  const floor = foot.map((_, i) =>
    pct(
      foot.filter((__, k) => Math.abs(rows[k].t - rows[i].t) <= JA_FLOOR_WINDOW_MS),
      0.75,
    ),
  );
  const inAir = (/** @type {number} */ i) => foot[i] < floor[i] - thr;
  const runs = [];
  for (let i = 0; i < rows.length; i++) {
    if (!inAir(i)) continue;
    let j = i;
    while (j + 1 < rows.length && inAir(j + 1)) j++;
    let lift = 0;
    for (let k = i; k <= j; k++) lift = Math.max(lift, floor[k] - foot[k]);
    if (j - i + 1 >= 2 && rows[j].t - rows[i].t >= JA_MIN_AIR_MS && i >= 1 && j <= rows.length - 2)
      runs.push({ a: i, b: j, lift });
    i = j;
  }
  return runs;
}

/**
 * The jump: of the stretches in the air, the highest with a raised arm before it.
 * @param {Analysis} a
 * @returns {Failure|null}
 */
export function findJump(a) {
  const { rows, numbers, cm } = a;
  const runs = airRuns(a);
  numbers.airRuns = runs.length;
  if (!runs.length) return { code: rows.some(r => r.tip !== null) ? "VJ_NO_JUMP" : "VJ_NO_STANDING_REACH" };
  // Walking in from the phone moves the feet up the picture like a jump: a jump with a raised arm before it goes first
  const armBefore = (/** @type {number} */ t) =>
    rows.filter(x => x.tip !== null && x.t < t && t - x.t <= JA_REACH_LOOKBACK_MS).length;
  const reached = runs.filter(r => armBefore(rows[r.a].t) >= JA_REACH_MIN_FRAMES);
  a.jump = (reached.length ? reached : runs).reduce((p, r) => (r.lift > p.lift ? r : p));
  a.takeT = rows[a.jump.a].t;
  a.landT = rows[a.jump.b].t;
  numbers.liftCm = tenth(a.jump.lift * cm);
  numbers.flightMs = Math.round(a.landT - a.takeT);
  return a.landT - a.takeT > JA_MAX_AIR_MS ? { code: "VJ_NOT_A_JUMP" } : null;
}

/**
 * The standing reach: the MOST COMMON fingertip height while the arm was up before the jump (not a strict still second,
 * and not one frame): the fingertip heights in the last JA_REACH_LOOKBACK_MS before take-off are grouped, and the
 * busiest
 * group (JA_REACH_BAND_CM wide) is the standing reach. A hand that drifted is still read; it only makes the result
 * amber.
 * @param {Analysis} a @returns {Failure|null}
 */
export function findReach(a) {
  const { rows, numbers, cm, takeT } = a;
  const armUp = rows.filter(r => r.tip !== null && r.t < takeT && takeT - r.t <= JA_REACH_LOOKBACK_MS);
  numbers.armFrames = armUp.length;
  if (armUp.length < JA_REACH_MIN_FRAMES) return { code: "VJ_NO_STANDING_REACH" };
  const half = JA_REACH_BAND_CM / cm / 2;
  const tip = (/** @type {Row} */ r) => /** @type {number} */ (r.tip);
  let best = /** @type {Row[]} */ ([]);
  for (const r of armUp) {
    const set = armUp.filter(o => tip(o) >= tip(r) - half && tip(o) <= tip(r) + half);
    if (set.length > best.length || (set.length === best.length && r.t > best[0].t)) best = set;
  }
  if (best.length < JA_REACH_MIN_FRAMES) return { code: "VJ_NO_STANDING_REACH" };
  const tips = best.map(tip);
  a.reach = best;
  a.reachTip = median(tips);
  a.driftCm = (pct(tips, 0.9) - pct(tips, 0.1)) * cm;
  a.reachSure = a.driftCm <= STANDING_REACH_MAX_DRIFT_CM && best.length >= JA_REACH_SURE_SHARE * armUp.length;
  numbers.driftCm = tenth(a.driftCm);
  numbers.holdMs = Math.round(best[best.length - 1].t - best[0].t);
  numbers.reachShare = hundredth(best.length / armUp.length);
  return null;
}

/**
 * The shake of the picture counts only where it matters: the frames of the standing reach and the jump, and only where
 * the background could be followed. A shake while setting up, or after landing, is nobody's business.
 * @param {Analysis} a @returns {Failure|null}
 */
export function checkShake(a) {
  const { rows, numbers, takeT, landT, reasons, ctx } = a;
  const spread = (/** @type {number[]} */ v) => pct(v, 0.95) - pct(v, 0.05);
  const critical = [
    ...a.reach.filter(r => takeT - r.t <= JA_SHAKE_REACH_MS),
    ...rows.filter(r => r.t >= takeT - JA_SHAKE_JUMP_PAD_MS && r.t <= landT + JA_SHAKE_JUMP_PAD_MS),
  ];
  const followed = critical.filter(r => r.camOk).map(r => r.cam);
  const shake = followed.length >= 3 ? spread(followed) : 0;
  const alignShare = critical.length ? followed.length / critical.length : 1;
  numbers.shakePx = tenth(shake);
  numbers.alignShare = hundredth(alignShare);
  numbers.shakeSetupPx = tenth(spread(rows.map(r => r.cam)));
  const unknown = alignShare < JA_ALIGN_MIN_SHARE;
  if (shake > JA_SHAKE_AMBER_PX || (shake > JA_SHAKE_OK_PX && unknown)) return { code: "VJ_PHONE_MOVED" };
  // a plain wall and no tilt to go by: a knock against the phone cannot be told from a jump
  if (unknown) reasons.push({ code: "VJ_SHAKE_UNKNOWN" });
  if (typeof ctx.tiltDeg === "number" && Math.abs(ctx.tiltDeg) > JA_TILT_MAX_DEG)
    reasons.push({ code: "PHONE_LEANS", params: { deg: tenth(Math.abs(ctx.tiltDeg)), maxDeg: JA_TILT_MAX_DEG } });
  if (shake > JA_SHAKE_OK_PX) reasons.push({ code: "VJ_SHAKE_CORRECTED", params: { px: shake } });
  if (!a.reachSure) reasons.push({ code: "VJ_STANDING_REACH_UNSURE" });
  return null;
}
