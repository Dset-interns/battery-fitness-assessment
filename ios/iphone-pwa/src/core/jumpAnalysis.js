// The vertical jump, measured from the saved clip, side-on (handbook Test 4: score = jump reach - standing reach, ruling C21).
// This is NOT the live scoring in index.html (that one is frozen against the measurement tag and wants both sides of the body in view, which a side-on
// athlete never gives). It reads the near side of the body on every frame of the recording, after it, with the camera's own shake taken out, and it reuses the
// existing reason codes so a result reads the same everywhere. Thresholds that exist already are imported from src/measure/verticalJump.js; the few new ones
// are named here and marked provisional (docs/TUNABLES.md): they are not validated against a tape measure yet.
import { STANDING_REACH_MAX_DRIFT_CM, STANDING_REACH_MAX_BEFORE_JUMP_MS, VJ_HEEL_RAISE_MAX_CM, MIN_SIDE_ON_SHARE } from "../measure/verticalJump.js";
import { median, pct, medianFilter } from "./numeric.js";

/** Both feet must be off the floor at least this long to count as a jump (handbook audit V4.6: 0.06 s). */
export const JA_MIN_AIR_MS = 60;
/** The ankles must rise this far above the running floor (cm) to be in the air, or 2.6 % of the shoulder-to-foot size, as the live scoring does. */
export const JA_LIFT_CM = 3.2;
/** The running floor is the 75th percentile of the ankle height over this window on each side (ms). */
export const JA_FLOOR_WINDOW_MS = 700;
/** The standing reach is read from the fingertip heights in this long before take-off. Provisional (the live scoring pairs a hold with a jump at most 6 s later). */
export const JA_REACH_LOOKBACK_MS = STANDING_REACH_MAX_BEFORE_JUMP_MS;
/** Fingertip heights within this band (cm, total width) are the same height. Provisional: the live scoring's 3 cm drift limit. */
export const JA_REACH_BAND_CM = STANDING_REACH_MAX_DRIFT_CM;
/** At least this many frames in the busiest band, or there is no standing reach. Provisional. */
export const JA_REACH_MIN_FRAMES = 5;
/** The heel raise is measured against the athlete's own flat stance when at least this many frames with the arm down came before the arm went up. Provisional. */
export const JA_HEEL_BASE_MIN_FRAMES = 3;
/** The busiest band must hold at least this share of the arm-up frames, or the standing reach is called unsure (amber). Provisional. */
export const JA_REACH_SURE_SHARE = 0.5;
/** The shake of the picture (p5 to p95 of its vertical shift) in the standing reach second and in the jump, up to which nothing is said. Provisional: to be set from the still-person shake test. */
export const JA_SHAKE_OK_PX = 8;
/** Up to this shake (with the alignment trusted on most of those frames) the jump is scored with the shake taken out, amber (VJ_SHAKE_CORRECTED); above it the take is VJ_PHONE_MOVED. Provisional. */
export const JA_SHAKE_AMBER_PX = 60;
/** The image alignment must have been trusted on at least this share of the frames of the standing reach and the jump, or a shake over JA_SHAKE_OK_PX cannot be corrected. Provisional. */
export const JA_ALIGN_MIN_SHARE = 0.6;
/** Of the standing-reach frames, only those in this long before take-off count for the shake (ms). Provisional. */
export const JA_SHAKE_REACH_MS = 1500;
/** The jump window used for the shake: from this long before take-off to this long after landing (ms). */
export const JA_SHAKE_JUMP_PAD_MS = 150;
const G = 9.81;

/**
 * @typedef {ReturnType<typeof import("./jumpGuide.js").jumpSample>} Sample
 * @typedef {{t: number, s: Sample, camY?: number, camOk?: boolean}} Frame  t in ms; camY: the camera's vertical shift against the first frame, in picture pixels (down is +); camOk: the alignment was trusted on this frame (default true)
 * @typedef {{code: string, params?: Record<string, unknown>}} Reason
 */

/**
 * @param {Frame[]} frames
 * @param {{cmPerPx: number, scaleTapped: boolean, refHeightCm: number}} ctx
 * @returns {{ok: true, value: number, reasons: Reason[], method: Reason, numbers: Record<string, number|null>} | {ok: false, code: string, params?: Record<string, unknown>, numbers: Record<string, number|null>}}
 */
export function analyzeJump(frames, ctx) {
  const cm = ctx.cmPerPx;
  const rows = frames.filter(f => f.s.present && f.s.footY !== null).map(f => ({
    t: f.t, tip: f.s.armUp && f.s.tipY !== null ? f.s.tipY - (f.camY || 0) : null, foot: /** @type {number} */ (f.s.footY) - (f.camY || 0),
    heel: f.s.heelRaisePx, side: f.s.sideOn, body: f.s.bodyPx || 0, cam: f.camY || 0, camOk: f.camOk !== false,
  }));
  /** @type {Record<string, number|null>} */
  const numbers = { frames: frames.length, usable: rows.length, durationMs: rows.length > 1 ? Math.round(rows[rows.length - 1].t - rows[0].t) : 0 };
  const fail = (/** @type {string} */ code, /** @type {Record<string, unknown>} */ params = {}) => ({ ok: /** @type {const} */ (false), code, params, numbers });
  if (rows.length < 12) return fail("VJ_NO_JUMP");

  const foot = medianFilter(rows.map(r => r.foot), 3);
  const bodyPx = median(rows.map(r => r.body).filter(b => b > 0)) || 1;
  const thr = Math.max(JA_LIFT_CM / cm, 0.026 * bodyPx);
  const floor = foot.map((_, i) => pct(foot.filter((__, k) => Math.abs(rows[k].t - rows[i].t) <= JA_FLOOR_WINDOW_MS), 0.75));

  // The airborne stretches (both ankles up by thr), the best one is the jump
  /** @type {Array<{a: number, b: number, lift: number}>} */ const runs = [];
  for (let i = 0; i < rows.length; i++) {
    if (foot[i] < floor[i] - thr) {
      let j = i, lift = 0;
      while (j + 1 < rows.length && foot[j + 1] < floor[j + 1] - thr) j++;
      for (let k = i; k <= j; k++) lift = Math.max(lift, floor[k] - foot[k]);
      if (j - i + 1 >= 2 && rows[j].t - rows[i].t >= JA_MIN_AIR_MS && i >= 1 && j <= rows.length - 2) runs.push({ a: i, b: j, lift });
      i = j;
    }
  }

  // The standing reach: the MOST COMMON fingertip height while the arm was up before the jump (not a strict still second, and not one frame): the fingertip heights in
  // the last JA_REACH_LOOKBACK_MS before take-off are grouped, and the busiest group (JA_REACH_BAND_CM wide) is the standing reach. A hand that drifted is still read; it
  // only makes the result amber.
  numbers.airRuns = runs.length;
  if (!runs.length) return fail(rows.some(r => r.tip !== null) ? "VJ_NO_JUMP" : "VJ_NO_STANDING_REACH");
  const jump = runs.reduce((p, r) => (r.lift > p.lift ? r : p));
  const takeT = rows[jump.a].t, landT = rows[jump.b].t;
  numbers.liftCm = Math.round(jump.lift * cm * 10) / 10; numbers.flightMs = Math.round(landT - takeT);

  const armIdx = rows.map((r, i) => i).filter(i => rows[i].tip !== null && rows[i].t < takeT && takeT - rows[i].t <= JA_REACH_LOOKBACK_MS);
  numbers.armFrames = armIdx.length;
  if (armIdx.length < JA_REACH_MIN_FRAMES) return fail("VJ_NO_STANDING_REACH");
  const bandPx = JA_REACH_BAND_CM / cm;
  let bestSet = /** @type {number[]} */ ([]);
  for (const i of armIdx) {
    const v = /** @type {number} */ (rows[i].tip);
    const set = armIdx.filter(k => { const w = /** @type {number} */ (rows[k].tip); return w >= v - bandPx / 2 && w <= v + bandPx / 2; });
    if (set.length > bestSet.length || (set.length === bestSet.length && rows[i].t > rows[bestSet[0]].t)) bestSet = set;
  }
  if (bestSet.length < JA_REACH_MIN_FRAMES) return fail("VJ_NO_STANDING_REACH");
  const clusterTips = bestSet.map(k => /** @type {number} */ (rows[k].tip));
  const best = { i: bestSet[0], j: bestSet[bestSet.length - 1], range: (pct(clusterTips, 0.9) - pct(clusterTips, 0.1)) * cm, tip: median(clusterTips) };
  numbers.driftCm = Math.round(best.range * 10) / 10;
  numbers.holdMs = Math.round(rows[best.j].t - rows[best.i].t); numbers.reachShare = Math.round(100 * bestSet.length / armIdx.length) / 100;

  // The shake of the picture counts only where it matters: the frames of the standing reach and the jump. A shake while setting up, or after landing, is nobody's business.
  const critical = [...bestSet.map(k => rows[k]).filter(r => takeT - r.t <= JA_SHAKE_REACH_MS), ...rows.filter(r => r.t >= takeT - JA_SHAKE_JUMP_PAD_MS && r.t <= landT + JA_SHAKE_JUMP_PAD_MS)];
  const camVals = critical.filter(r => r.camOk).map(r => r.cam), shake = camVals.length >= 3 ? pct(camVals, 0.95) - pct(camVals, 0.05) : 0;      // only where the background could be followed
  const alignShare = critical.length ? critical.filter(r => r.camOk).length / critical.length : 1;
  numbers.shakePx = Math.round(shake * 10) / 10; numbers.alignShare = Math.round(alignShare * 100) / 100;
  numbers.shakeSetupPx = Math.round((pct(rows.map(r => r.cam), 0.95) - pct(rows.map(r => r.cam), 0.05)) * 10) / 10;
  if (shake > JA_SHAKE_AMBER_PX || (shake > JA_SHAKE_OK_PX && alignShare < JA_ALIGN_MIN_SHARE)) return fail("VJ_PHONE_MOVED");

  /** @type {Reason[]} */ const reasons = [];
  if (shake > JA_SHAKE_OK_PX) reasons.push({ code: "VJ_SHAKE_CORRECTED", params: { px: shake } });
  if (best.range > STANDING_REACH_MAX_DRIFT_CM || bestSet.length < JA_REACH_SURE_SHARE * armIdx.length) reasons.push({ code: "VJ_STANDING_REACH_UNSURE" });

  // Heels down at the standing reach (handbook: "without raising heels"). The heel point and the toe point of a flat foot are NOT at the same height in the picture: seen from a phone
  // held higher than the floor, a foot turned a little towards the camera shows its toe lower than its heel. So the heel raise is measured AGAINST THE ATHLETE'S OWN FLAT STANCE,
  // taken from the frames before the arm went up: how much more the heel is above the toe at the standing reach than it was when standing. Without such frames (the recording
  // began with the arm already up) the absolute reading is used, and only a gross one (twice the limit) rejects; anything in between is amber, "could not be checked fairly".
  const heels = bestSet.map(k => rows[k].heel).filter(/** @returns {x is number} */ x => x !== null);
  if (!heels.length) reasons.push({ code: "VJ_HEELS_NOT_SEEN" });
  else {
    const before = rows.filter(r => r.t < rows[bestSet[0]].t && r.tip === null && r.heel !== null).map(r => /** @type {number} */ (r.heel));
    numbers.heelAbsCm = Math.round(median(heels) * cm * 10) / 10;
    if (before.length >= JA_HEEL_BASE_MIN_FRAMES) {
      const heelCm = (median(heels) - median(before)) * cm; numbers.heelCm = Math.round(heelCm * 10) / 10; numbers.heelBaseCm = Math.round(median(before) * cm * 10) / 10;
      if (heelCm > VJ_HEEL_RAISE_MAX_CM) return { ...fail("VJ_HEELS_RAISED", { cm: Math.round(heelCm * 10) / 10, maxCm: VJ_HEEL_RAISE_MAX_CM }) };
    } else {
      const absCm = median(heels) * cm; numbers.heelCm = Math.round(absCm * 10) / 10;
      if (absCm > 2 * VJ_HEEL_RAISE_MAX_CM) return { ...fail("VJ_HEELS_RAISED", { cm: Math.round(absCm * 10) / 10, maxCm: VJ_HEEL_RAISE_MAX_CM }) };
      if (absCm > VJ_HEEL_RAISE_MAX_CM) reasons.push({ code: "VJ_HEELS_NOT_SEEN" });
    }
  }

  // The jump reach: the highest fingertip while in the air
  const air = rows.slice(jump.a, jump.b + 1).map(r => r.tip).filter(/** @returns {x is number} */ x => x !== null);
  const aroundAir = rows.filter(r => r.t >= takeT - 150 && r.t <= landT + 50).map(r => r.tip).filter(/** @returns {x is number} */ x => x !== null);
  const apexSet = aroundAir.length ? aroundAir : air;
  if (!apexSet.length) return fail("VJ_TIP_NOT_VISIBLE");
  const top3 = [...apexSet].sort((x, y) => x - y).slice(0, 3), apex = top3.length >= 3 ? top3[1] : top3[0];      // the middle of the three highest readings: one spike frame cannot set the reach
  const jumpCm = (best.tip - apex) * cm;
  numbers.jumpCm = Math.round(jumpCm * 10) / 10;
  if (!(jumpCm > 0)) return fail("VJ_REACH_NOT_ABOVE");

  const flightMs = landT - takeT, flightCm = G * (flightMs / 1000) ** 2 / 8 * 100;
  numbers.ankleCm = Math.round(jump.lift * cm * 10) / 10; numbers.flightCm = Math.round(flightCm * 10) / 10;

  const span = rows.filter(r => r.t >= rows[best.i].t && r.t <= landT).filter(r => r.side !== null);
  const share = span.length ? span.filter(r => r.side === true).length / span.length : null;
  numbers.sideShare = share === null ? null : Math.round(share * 100) / 100;
  if (share !== null && share < MIN_SIDE_ON_SHARE) reasons.push({ code: "NOT_SIDE_ON", params: { share } });
  if (!ctx.scaleTapped) reasons.push({ code: "NO_TAPE_REFERENCE", params: { cm: Math.round(ctx.refHeightCm * 10) / 10 } });

  return { ok: true, value: Math.round(jumpCm * 10) / 10, reasons, method: { code: "METHOD_VJUMP", params: { jumpCm: Math.round(jumpCm * 10) / 10, ankleCm: Math.round(jump.lift * cm * 10) / 10, flightMs: Math.round(flightMs) } }, numbers };
}
