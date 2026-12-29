// The vertical jump, measured from the saved clip, side-on (handbook Test 4: score = jump reach - standing reach,
// ruling C21). This is NOT the live scoring in index.html (that one is frozen against the measurement tag and
// wants both sides of the body in view, which a side-on athlete never gives). It reads the near side of the body
// on every frame of the recording, after it, with the camera's own shake taken out, and it reuses the existing
// reason codes so a result reads the same everywhere. Thresholds that exist already are imported from
// src/tests/vertical-jump/measure.js; the few new ones are named here and marked provisional (docs/TUNABLES.md): they are
// not validated against a tape measure yet.
import { median, medianFilter, pct } from "../../shared/numeric.js";
import {
  MIN_SIDE_ON_SHARE,
  STANDING_REACH_MAX_BEFORE_JUMP_MS,
  STANDING_REACH_MAX_DRIFT_CM,
  VJ_HEEL_RAISE_MAX_CM,
} from "./measure.js";

/** Both feet must be off the floor at least this long to count as a jump (handbook audit V4.6: 0.06 s). */
export const JA_MIN_AIR_MS = 60;

/**
 * The ankles must rise this far above the running floor (cm) to be in the air, or 2.6 % of the shoulder-to-foot
 * size, as the live scoring does.
 */
export const JA_LIFT_CM = 3.2;

/** The running floor is the 75th percentile of the ankle height over this window on each side (ms). */
export const JA_FLOOR_WINDOW_MS = 700;

/**
 * The standing reach is read from the fingertip heights in this long before take-off. Provisional (the live
 * scoring pairs a hold with a jump at most 6 s later).
 */
export const JA_REACH_LOOKBACK_MS = STANDING_REACH_MAX_BEFORE_JUMP_MS;

/**
 * Fingertip heights within this band (cm, total width) are the same height. Provisional: the live scoring's 3
 * cm drift limit.
 */
export const JA_REACH_BAND_CM = STANDING_REACH_MAX_DRIFT_CM;

/** At least this many frames in the busiest band, or there is no standing reach. Provisional. */
export const JA_REACH_MIN_FRAMES = 5;

/**
 * The heel raise is measured against the athlete's own flat stance when at least this many frames with the arm
 * down came before the arm went up. Provisional.
 */
export const JA_HEEL_BASE_MIN_FRAMES = 3;

/**
 * The busiest band must hold at least this share of the arm-up frames, or the standing reach is called unsure
 * (amber). Provisional.
 */
export const JA_REACH_SURE_SHARE = 0.5;

/**
 * The shake of the picture (p5 to p95 of its vertical shift) in the standing reach second and in the jump, up
 * to which nothing is said. Provisional: to be set from the still-person shake test.
 */
export const JA_SHAKE_OK_PX = 8;

/**
 * Up to this shake (with the alignment trusted on most of those frames) the jump is scored with the shake taken
 * out, amber (VJ_SHAKE_CORRECTED); above it the take is VJ_PHONE_MOVED. Provisional.
 */
export const JA_SHAKE_AMBER_PX = 60;

/**
 * The image alignment must have been trusted on at least this share of the frames of the standing reach and the
 * jump, or a shake over JA_SHAKE_OK_PX cannot be corrected. Provisional.
 */
export const JA_ALIGN_MIN_SHARE = 0.6;

/** Of the standing-reach frames, only those in this long before take-off count for the shake (ms). Provisional. */
export const JA_SHAKE_REACH_MS = 1500;

/** The jump window used for the shake: from this long before take-off to this long after landing (ms). */
export const JA_SHAKE_JUMP_PAD_MS = 150;

// ---- Was it a jump on the spot, with a stretched arm? The live reading always asked this; the reading of the
// saved clip, which replaces it, did not, so a step, a box and a bent arm came out green (virtual tests, 27 Dec
// 2026). Limits marked "live" are the ones of src/tests/vertical-jump/result.js; the others are our own design
// (docs/TUNABLES.md).
/**
 * Nobody stays in the air longer than this (ms, live: 0.75 s, a jump of about 70 cm by the ankles). Longer is a
 * box, a step or a phone that moved.
 */
export const JA_MAX_AIR_MS = 750;

/**
 * The feet must come back to the row they left (cm, live: 6). A box, or a big step toward or away from the
 * phone, changes it.
 */
export const JA_FLOOR_REJECT_CM = 6;

/**
 * From this change of the foot row (cm) the result is amber: a phone at 1 m height and 3.3 m away sees 2 cm
 * when the athlete comes about 7 cm nearer, and that adds about 2 to 3 cm.
 */
export const JA_FLOOR_AMBER_CM = 2;

/**
 * Sideways from the standing reach to the take-off, or from the take-off to the landing (cm, live: 30): over
 * it, a step or a run-up.
 */
export const JA_STEP_REJECT_CM = 30;

/** From this (half the limit) the result is amber. */
export const JA_STEP_AMBER_CM = 15;

/**
 * The elbow of the raised arm at the standing reach (degrees, live: 145): under it the arm is bent, the
 * standing reach is too low and the jump too high.
 */
export const JA_ARM_STRAIGHT_DEG = 145;

/** The elbow must be seen in this share of the frames of the standing reach (live: VJ_MIN_STANDING_SEEN_SHARE). */
export const JA_ELBOW_MIN_SHARE = 0.5;

/**
 * Where the athlete stands before the take-off is read from this long to this long before it (ms), so the push
 * off the toes is not in it; after the landing, over the same length.
 */
export const JA_STAND_FROM_MS = 900;
export const JA_STAND_TO_MS = 300;

/**
 * Shoulder to ankle as a share of the height (Winter 2009: 0.818 - 0.039), and how much bigger or smaller than
 * that the body may read with the sheet. Bigger says the athlete stood away from the wall with the sheet. Wide
 * on purpose (own design): bodies differ, and the joints the model gives are not exactly the anatomical ones,
 * so only a clear case is named (about 50 cm from the wall).
 */
export const JA_BODY_SHARE = 0.78;
export const JA_BODY_BIGGER_MAX = 0.05;
export const JA_BODY_SMALLER_MAX = 0.12;

/**
 * The raised arm (shoulder to fingertip) may be this much shorter at the standing reach than in the jump (cm);
 * more, and the standing reach was not fully stretched. Own design.
 */
export const JA_ARM_STRETCH_CM = 5;

/**
 * The phone may be tilted this far (degrees) for green: at 5 degrees the virtual tests read 1.3 cm wrong, at 10
 * degrees 2.7 cm (target 2 cm). Own design.
 */
export const JA_TILT_MAX_DEG = 6;

/**
 * A landing nearer to or further from the phone is not the feet on another level (a box) when the feet's row
 * and the body's size say the same distance, within this share. A 10 cm box differs by about 0.08; a landing 16
 * cm nearer, from a real recording (27 Dec 2026), by about 0.01. Own design. Only then the drift is judged in
 * cm on the floor, with the same limits as sideways (JA_STEP_*), and taken out of the height.
 */
export const JA_DEPTH_AGREE = 0.04;

/**
 * The body's size after the landing is read as its upright size over this long (ms), because it is still bent
 * just after it.
 */
export const JA_UPRIGHT_MS = 1500;

const G = 9.81;

/**
 * @typedef {ReturnType<typeof import("./guide.js").jumpSample>} Sample
 * @typedef {{t: number, s: Sample, camY?: number, camOk?: boolean}} Frame t in ms; camY: the camera's vertical
 *   shift against the first frame, in picture pixels (down is +); camOk: the alignment was trusted on this frame
 *   (default true)
 * @typedef {{code: string, params?: Record<string, unknown>}} Reason
 */

/**
 * @param {Frame[]} frames
 * @param {{cmPerPx: number, scaleTapped: boolean, refHeightCm: number, heightMeasured?: boolean, tiltDeg?:
 *   number|null, byHeight?: boolean, size?: {sure: boolean, gapCm: (lowY: number, highY: number, handNear:
 *   boolean|null) => number}|null, lens?: {focalPx: number, horizonY: number}|null}} ctx lens: the focal length
 *   and the row of the horizon in the picture, null when the phone gave no tilt; tiltDeg: how far the phone was
 *   tilted, null when it did not say; heightMeasured: refHeightCm was measured by the camera, so it can check the
 *   sheet
 * @returns {{ok: true, value: number, reasons: Reason[], method: Reason, proof: Array<{row: "rules"|"second",
 *   used: number, why: {code: string, params?: Record<string, unknown>}}>, numbers: Record<string, number|null>}
 *   | {ok: false, code: string, params?: Record<string, unknown>, numbers: Record<string, number|null>}}
 */
export function analyzeJump(frames, ctx) {
  const cm = ctx.cmPerPx;
  const rows = frames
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
  /** @type {Record<string, number|null>} */
  const numbers = {
    frames: frames.length,
    usable: rows.length,
    durationMs: rows.length > 1 ? Math.round(rows[rows.length - 1].t - rows[0].t) : 0,
  };
  const fail = (/** @type {string} */ code, /** @type {Record<string, unknown>} */ params = {}) => ({
    ok: /** @type {const} */ (false),
    code,
    params,
    numbers,
  });
  if (rows.length < 12) return fail("VJ_NO_JUMP");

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

  // The airborne stretches (both ankles up by thr), the best one is the jump
  /** @type {Array<{a: number, b: number, lift: number}>} */ const runs = [];
  for (let i = 0; i < rows.length; i++) {
    if (foot[i] < floor[i] - thr) {
      let j = i;
      let lift = 0;
      while (j + 1 < rows.length && foot[j + 1] < floor[j + 1] - thr) j++;
      for (let k = i; k <= j; k++) lift = Math.max(lift, floor[k] - foot[k]);
      if (j - i + 1 >= 2 && rows[j].t - rows[i].t >= JA_MIN_AIR_MS && i >= 1 && j <= rows.length - 2)
        runs.push({ a: i, b: j, lift });
      i = j;
    }
  }

  // The standing reach: the MOST COMMON fingertip height while the arm was up before the jump (not a strict still
  // second, and not one frame): the fingertip heights in the last JA_REACH_LOOKBACK_MS before take-off are
  // grouped, and the busiest group (JA_REACH_BAND_CM wide) is the standing reach. A hand that drifted is still
  // read; it only makes the result amber.
  numbers.airRuns = runs.length;
  if (!runs.length) return fail(rows.some(r => r.tip !== null) ? "VJ_NO_JUMP" : "VJ_NO_STANDING_REACH");
  // Walking in from the phone moves the feet up the picture like a jump: a jump with a raised arm before it goes first
  const reached = runs.filter(
    r =>
      rows.filter(x => x.tip !== null && x.t < rows[r.a].t && rows[r.a].t - x.t <= JA_REACH_LOOKBACK_MS).length >=
      JA_REACH_MIN_FRAMES,
  );
  const jump = (reached.length ? reached : runs).reduce((p, r) => (r.lift > p.lift ? r : p));
  const takeT = rows[jump.a].t;
  const landT = rows[jump.b].t;
  numbers.liftCm = Math.round(jump.lift * cm * 10) / 10;
  numbers.flightMs = Math.round(landT - takeT);

  if (landT - takeT > JA_MAX_AIR_MS) return fail("VJ_NOT_A_JUMP");

  const armIdx = rows
    .map((r, i) => i)
    .filter(i => rows[i].tip !== null && rows[i].t < takeT && takeT - rows[i].t <= JA_REACH_LOOKBACK_MS);
  numbers.armFrames = armIdx.length;
  if (armIdx.length < JA_REACH_MIN_FRAMES) return fail("VJ_NO_STANDING_REACH");
  const bandPx = JA_REACH_BAND_CM / cm;
  let bestSet = /** @type {number[]} */ ([]);
  for (const i of armIdx) {
    const v = /** @type {number} */ (rows[i].tip);
    const set = armIdx.filter(k => {
      const w = /** @type {number} */ (rows[k].tip);
      return w >= v - bandPx / 2 && w <= v + bandPx / 2;
    });
    if (set.length > bestSet.length || (set.length === bestSet.length && rows[i].t > rows[bestSet[0]].t)) bestSet = set;
  }
  if (bestSet.length < JA_REACH_MIN_FRAMES) return fail("VJ_NO_STANDING_REACH");
  const clusterTips = bestSet.map(k => /** @type {number} */ (rows[k].tip));
  const best = {
    i: bestSet[0],
    j: bestSet[bestSet.length - 1],
    range: (pct(clusterTips, 0.9) - pct(clusterTips, 0.1)) * cm,
    tip: median(clusterTips),
  };
  numbers.driftCm = Math.round(best.range * 10) / 10;
  numbers.holdMs = Math.round(rows[best.j].t - rows[best.i].t);
  numbers.reachShare = Math.round((100 * bestSet.length) / armIdx.length) / 100;

  // The shake of the picture counts only where it matters: the frames of the standing reach and the jump. A shake
  // while setting up, or after landing, is nobody's business.
  const critical = [
    ...bestSet.map(k => rows[k]).filter(r => takeT - r.t <= JA_SHAKE_REACH_MS),
    ...rows.filter(r => r.t >= takeT - JA_SHAKE_JUMP_PAD_MS && r.t <= landT + JA_SHAKE_JUMP_PAD_MS),
  ];
  const camVals = critical.filter(r => r.camOk).map(r => r.cam);
  // only where the background could be followed
  const shake = camVals.length >= 3 ? pct(camVals, 0.95) - pct(camVals, 0.05) : 0;
  const alignShare = critical.length ? critical.filter(r => r.camOk).length / critical.length : 1;
  numbers.shakePx = Math.round(shake * 10) / 10;
  numbers.alignShare = Math.round(alignShare * 100) / 100;
  numbers.shakeSetupPx =
    Math.round(
      (pct(
        rows.map(r => r.cam),
        0.95,
      ) -
        pct(
          rows.map(r => r.cam),
          0.05,
        )) *
        10,
    ) / 10;
  if (shake > JA_SHAKE_AMBER_PX || (shake > JA_SHAKE_OK_PX && alignShare < JA_ALIGN_MIN_SHARE))
    return fail("VJ_PHONE_MOVED");

  /** @type {Reason[]} */ const reasons = [];
  // a plain wall and no tilt to go by: a knock against the phone cannot be told from a jump
  if (alignShare < JA_ALIGN_MIN_SHARE) reasons.push({ code: "VJ_SHAKE_UNKNOWN" });
  if (typeof ctx.tiltDeg === "number" && Math.abs(ctx.tiltDeg) > JA_TILT_MAX_DEG)
    reasons.push({
      code: "PHONE_LEANS",
      params: { deg: Math.round(Math.abs(ctx.tiltDeg) * 10) / 10, maxDeg: JA_TILT_MAX_DEG },
    });
  if (shake > JA_SHAKE_OK_PX) reasons.push({ code: "VJ_SHAKE_CORRECTED", params: { px: shake } });
  if (best.range > STANDING_REACH_MAX_DRIFT_CM || bestSet.length < JA_REACH_SURE_SHARE * armIdx.length)
    reasons.push({ code: "VJ_STANDING_REACH_UNSURE" });

  // Heels down at the standing reach (handbook: "without raising heels"). The heel point and the toe point of a
  // flat foot are NOT at the same height in the picture: seen from a phone held higher than the floor, a foot
  // turned a little towards the camera shows its toe lower than its heel. So the heel raise is measured AGAINST
  // THE ATHLETE'S OWN FLAT STANCE, taken from the frames before the arm went up: how much more the heel is above
  // the toe at the standing reach than it was when standing. Without such frames (the recording began with the arm
  // already up) the absolute reading is used, and only a gross one (twice the limit) rejects; anything in between
  // is amber, "could not be checked fairly".
  const heels = bestSet.map(k => rows[k].heel).filter(/** @returns {x is number} */ x => x !== null);
  if (!heels.length) reasons.push({ code: "VJ_HEELS_NOT_SEEN" });
  else {
    const before = rows
      .filter(r => r.t < rows[bestSet[0]].t && r.tip === null && r.heel !== null)
      .map(r => /** @type {number} */ (r.heel));
    numbers.heelAbsCm = Math.round(median(heels) * cm * 10) / 10;
    if (before.length >= JA_HEEL_BASE_MIN_FRAMES) {
      const heelCm = (median(heels) - median(before)) * cm;
      numbers.heelCm = Math.round(heelCm * 10) / 10;
      numbers.heelBaseCm = Math.round(median(before) * cm * 10) / 10;
      if (heelCm > VJ_HEEL_RAISE_MAX_CM)
        return { ...fail("VJ_HEELS_RAISED", { cm: Math.round(heelCm * 10) / 10, maxCm: VJ_HEEL_RAISE_MAX_CM }) };
    } else {
      const absCm = median(heels) * cm;
      numbers.heelCm = Math.round(absCm * 10) / 10;
      if (absCm > 2 * VJ_HEEL_RAISE_MAX_CM)
        return { ...fail("VJ_HEELS_RAISED", { cm: Math.round(absCm * 10) / 10, maxCm: VJ_HEEL_RAISE_MAX_CM }) };
      if (absCm > VJ_HEEL_RAISE_MAX_CM) reasons.push({ code: "VJ_HEELS_NOT_SEEN" });
    }
  }

  // On the spot? Where the feet and the hips are at the standing reach, just before the take-off and after the
  // landing. A step sideways, a step toward or away from the phone (the feet stand on another row of the picture)
  // and a box all show here.
  const place = (/** @type {typeof rows} */ list) => {
    const hx = list.map(r => r.hipX).filter(/** @returns {x is number} */ x => x !== null);
    return list.length ? { foot: median(list.map(r => r.foot)), x: hx.length ? median(hx) : null } : null;
  };
  const atReach = place(bestSet.map(k => rows[k]));
  const before = place(rows.filter(r => r.t >= takeT - JA_STAND_FROM_MS && r.t <= takeT - JA_STAND_TO_MS));
  const after = place(rows.filter(r => r.t >= landT + JA_STAND_TO_MS && r.t <= landT + JA_STAND_FROM_MS));
  const apart = (/** @type {typeof before} */ a, /** @type {typeof before} */ b, /** @type {"foot"|"x"} */ k) => {
    const p = a && a[k];
    const q = b && b[k];
    return typeof p === "number" && typeof q === "number" ? Math.abs(p - q) * cm : null;
  };
  const most = (/** @type {Array<number|null>} */ v) => {
    const f = v.filter(/** @returns {x is number} */ x => x !== null);
    return f.length ? Math.max(...f) : null;
  };
  const floorCm = most([apart(atReach, before, "foot"), apart(before, after, "foot"), apart(atReach, after, "foot")]);
  const stepCm = most([apart(atReach, before, "x"), apart(before, after, "x"), apart(atReach, after, "x")]);
  const r1 = (/** @type {number|null} */ v) => (v === null ? null : Math.round(v * 10) / 10);
  numbers.floorCm = r1(floorCm);
  numbers.stepCm = r1(stepCm);
  if (stepCm !== null && stepCm > JA_STEP_REJECT_CM) return fail("VJ_RUNUP");
  // Toward or away from the phone: a foot on the floor stands lower in the picture the nearer it is, and the whole
  // body is bigger by the same share. When both say the same, it is a drift and not a box.
  const drift = (() => {
    if (!ctx.lens || !atReach || !before || !after) return null;
    const lens = ctx.lens;
    const down = (/** @type {number} */ y) => y - lens.horizonY;
    const base = down(atReach.foot);
    if (!(base > 0) || !(down(after.foot) > 0) || !(down(before.foot) > 0)) return null;
    const size0 = median(bestSet.map(k => rows[k].body));
    const late = rows.filter(r => r.t >= landT + JA_STAND_TO_MS && r.t <= landT + JA_UPRIGHT_MS).map(r => r.body);
    if (!(size0 > 0) || late.length < JA_REACH_MIN_FRAMES) return null;
    const byFeet = down(after.foot) / base;
    const bySize = pct(late, 0.75) / size0;
    const wall = cm * lens.focalPx; // how much nearer after than at the standing reach; how far the sheet is (cm)
    if (Math.abs(byFeet - bySize) > JA_DEPTH_AGREE || Math.abs(before.foot - atReach.foot) * cm > JA_FLOOR_AMBER_CM)
      return null; // a step before the take-off is not a drift in the air
    // in the air the distance changes evenly: at the top half of it is done
    return { cm: Math.abs(1 - 1 / byFeet) * wall, apexNear: 2 / (1 + 1 / byFeet), horizonY: lens.horizonY };
  })();
  if (drift) numbers.depthCm = r1(drift.cm);
  if (drift ? drift.cm > JA_STEP_REJECT_CM : floorCm !== null && floorCm > JA_FLOOR_REJECT_CM)
    return fail("VJ_MOVED_TOWARD_CAMERA");
  if ((floorCm !== null && floorCm > JA_FLOOR_AMBER_CM) || (stepCm !== null && stepCm > JA_STEP_AMBER_CM))
    reasons.push({
      code: "VJ_MOVED_UNSURE",
      params: { cm: r1(Math.max((drift ? drift.cm : floorCm) ?? 0, stepCm ?? 0)) },
    });

  // The arm stretched at the standing reach: a bent arm makes the standing reach too low and the jump too high by
  // the same amount
  const elbows = bestSet.map(k => rows[k].elbow).filter(/** @returns {x is number} */ x => x !== null);
  const armDeg = elbows.length >= JA_ELBOW_MIN_SHARE * bestSet.length ? median(elbows) : null;
  numbers.armDeg = r1(armDeg);
  if (armDeg !== null && armDeg < JA_ARM_STRAIGHT_DEG)
    return fail("VJ_ARM_BENT", { deg: Math.round(armDeg), minDeg: JA_ARM_STRAIGHT_DEG });
  if (armDeg === null) reasons.push({ code: "VJ_ARM_NOT_VERIFIED" });

  // The jump reach: the highest fingertip while in the air
  const air = rows
    .slice(jump.a, jump.b + 1)
    .map(r => r.tip)
    .filter(/** @returns {x is number} */ x => x !== null);
  const aroundAir = rows
    .filter(r => r.t >= takeT - 150 && r.t <= landT + 50)
    .map(r => r.tip)
    .filter(/** @returns {x is number} */ x => x !== null);
  const apexSet = aroundAir.length ? aroundAir : air;
  if (!apexSet.length) return fail("VJ_TIP_NOT_VISIBLE");
  const top3 = [...apexSet].sort((x, y) => x - y).slice(0, 3);
  // the middle of the three highest readings: one spike frame cannot set the reach
  const apex = top3.length >= 3 ? top3[1] : top3[0];
  // Nearer to the phone everything is further from the horizon in the picture: the fingertip at the top is put
  // back to the distance of the standing reach
  const fix = drift && floorCm !== null && floorCm > JA_FLOOR_AMBER_CM ? drift : null;
  const apexThere = fix ? fix.horizonY + (apex - fix.horizonY) / fix.apexNear : apex;
  if (fix) numbers.depthFixCm = r1((apexThere - apex) * cm);
  // With the size from the athlete's height the two lines are put at the distance of the raised hand, with the
  // phone's tilt (src/tests/shared/standingSize.js)
  const sides = bestSet.map(k => rows[k].near).filter(v => v !== null);
  const handNear = sides.length ? sides.filter(v => v).length * 2 >= sides.length : null;
  const jumpCm = ctx.size ? ctx.size.gapCm(best.tip, apexThere, handNear) : (best.tip - apexThere) * cm;
  numbers.reachY = Math.round(best.tip * 10) / 10;
  numbers.topY = Math.round(apex * 10) / 10;
  numbers.handNear = handNear === null ? null : handNear ? 1 : 0;
  {
    const top = rows
      .filter(r => r.tip !== null && r.t >= takeT - 150 && r.t <= landT + 50)
      .reduce((p, r) =>
        Math.abs(/** @type {number} */ (r.tip) - apex) < Math.abs(/** @type {number} */ (p.tip) - apex) ? r : p,
      );
    numbers.topMs = top.t;
    numbers.topCamY = top.cam;
    numbers.holdFromMs = rows[best.i].t;
    numbers.holdToMs = rows[best.j].t;
  }
  numbers.jumpCm = Math.round(jumpCm * 10) / 10;
  if (!(jumpCm > 0)) return fail("VJ_REACH_NOT_ABOVE");

  const flightMs = landT - takeT;
  const flightCm = ((G * (flightMs / 1000) ** 2) / 8) * 100;
  numbers.ankleCm = Math.round(jump.lift * cm * 10) / 10;
  numbers.flightCm = Math.round(flightCm * 10) / 10;

  // The arm as long at the standing reach as in the jump? Shorter there says it was not fully stretched, and the
  // jump reads too high by the difference
  const armAt = (/** @type {typeof rows} */ list) => {
    const v = list.map(r => r.arm).filter(/** @returns {x is number} */ x => x !== null);
    return v.length ? median(v) : null;
  };
  const armReach = armAt(bestSet.map(k => rows[k]));
  const armAir = armAt(
    rows.filter(r => r.tip !== null && r.tip <= apex + bandPx && r.t >= takeT - 150 && r.t <= landT + 50),
  );
  const armCm = armReach !== null && armAir !== null ? (armAir - armReach) * cm : null;
  numbers.armShortCm = r1(armCm);
  if (armCm !== null && Math.abs(armCm) > JA_ARM_STRETCH_CM)
    reasons.push({ code: "VJ_ARM_LENGTH", params: { cm: Math.round(Math.abs(armCm)) } });
  // The sheet and the athlete at the same distance? The body measured with the sheet against the height the camera
  // measured in Test 1
  if (ctx.scaleTapped && ctx.heightMeasured) {
    const stand = bestSet.map(k => rows[k].body).filter(b => b > 0);
    const off = stand.length ? (median(stand) * cm) / (JA_BODY_SHARE * ctx.refHeightCm) - 1 : 0;
    numbers.bodyOffPct = Math.round(off * 1000) / 10;
    if (off > JA_BODY_BIGGER_MAX || off < -JA_BODY_SMALLER_MAX)
      reasons.push({ code: "VJ_SCALE_BODY_DISAGREE", params: { pct: Math.round(Math.abs(off) * 100) } });
  }

  const span = rows.filter(r => r.t >= rows[best.i].t && r.t <= landT).filter(r => r.side !== null);
  const share = span.length ? span.filter(r => r.side === true).length / span.length : null;
  numbers.sideShare = share === null ? null : Math.round(share * 100) / 100;
  if (share !== null && share < MIN_SIDE_ON_SHARE) reasons.push({ code: "NOT_SIDE_ON", params: { share } });
  if (ctx.byHeight) {
    // the measured height is the ruler; amber only when it was not measured, or the standing pictures do not give
    // a sure size
    if (!ctx.heightMeasured)
      reasons.push({ code: "NO_TAPE_REFERENCE_AGE", params: { cm: Math.round(ctx.refHeightCm) } });
    if (!ctx.size || !ctx.size.sure) reasons.push({ code: "VJ_SIZE_UNSURE" });
  } else if (!ctx.scaleTapped)
    reasons.push({ code: "NO_TAPE_REFERENCE", params: { cm: Math.round(ctx.refHeightCm * 10) / 10 } });

  // Each proof brings the words for an instructor, used when it comes close to its limit and costs points
  // (src/scoring/confidenceMeter.js)
  /** @type {Array<{row: "rules"|"second", used: number, why: {code: string, params?: Record<string, unknown>}}>} */ const proof =
    []; // the second check, the time in the air, is added by src/tests/vertical-jump/read.js: it needs the whole body
  if (armCm !== null)
    proof.push({
      row: "second",
      used: armCm / JA_ARM_STRETCH_CM,
      why: { code: "VJ_NEAR_ARM", params: { cm: Math.abs(armCm), maxCm: JA_ARM_STRETCH_CM } },
    });
  if (floorCm !== null && stepCm !== null) {
    const floorMore = floorCm / JA_FLOOR_AMBER_CM > stepCm / JA_STEP_AMBER_CM;
    proof.push({
      row: "rules",
      used: Math.max(floorCm / JA_FLOOR_AMBER_CM, stepCm / JA_STEP_AMBER_CM),
      why: {
        code: "VJ_NEAR_SPOT",
        params: floorMore ? { cm: floorCm, maxCm: JA_FLOOR_AMBER_CM } : { cm: stepCm, maxCm: JA_STEP_AMBER_CM },
      },
    });
  }
  return {
    ok: true,
    value: Math.round(jumpCm * 10) / 10,
    reasons,
    proof,
    method: {
      code: "METHOD_VJUMP",
      params: {
        jumpCm: Math.round(jumpCm * 10) / 10,
        ankleCm: Math.round(jump.lift * cm * 10) / 10,
        flightMs: Math.round(flightMs),
      },
    },
    numbers,
  };
}
