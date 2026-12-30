// The vertical jump, measured from the saved clip, side-on (handbook Test 4: score = jump reach - standing reach,
// ruling C21). This is NOT the live scoring in the old page (that one is frozen against the measurement tag and
// wants both sides of the body in view, which a side-on athlete never gives). It reads the near side of the body
// on every frame of the recording, after it, with the camera's own shake taken out, and it reuses the existing
// reason codes so a result reads the same everywhere. Thresholds that exist already are imported from
// src/tests/vertical-jump/measure.js; the few new ones are named here and marked provisional
// (docs/development/TUNABLES.md): they are
// not validated against a tape measure yet.
import { median } from "../../shared/numeric.js";
import {
  JA_ARM_STRETCH_CM,
  JA_BODY_BIGGER_MAX,
  JA_BODY_SHARE,
  JA_BODY_SMALLER_MAX,
  JA_FLOOR_AMBER_CM,
  JA_REACH_BAND_CM,
  JA_STEP_AMBER_CM,
} from "./analysisLimits.js";
import { checkArm, checkHeels, checkSpot } from "./analysisChecks.js";
import { checkShake, findJump, findReach, rowsOf } from "./analysisReach.js";
import { MIN_SIDE_ON_SHARE } from "./measure.js";

const G = 9.81;
/** The fingertip is looked for from this long before the take-off to this long after the landing. */
const TOP_BEFORE_MS = 150;
const TOP_AFTER_MS = 50;

/**
 * @typedef {ReturnType<typeof import("./sample.js").jumpSample>} Sample
 * @typedef {{t: number, s: Sample, camY?: number, camOk?: boolean}} Frame t in ms; camY: the camera's vertical
 *   shift against the first frame, in picture pixels (down is +); camOk: the alignment was trusted on this frame
 *   (default true)
 * @typedef {{code: string, params?: Record<string, unknown>}} Reason
 */
/**
 * @typedef {{t: number, hipX: number|null, elbow: number|null, near: boolean|null, arm: number|null, tip: number|null,
 *   foot: number, heel: number|null, side: boolean|null, body: number, cam: number, camOk: boolean}} Row one frame, the
 *   camera's own shake taken out
 * @typedef {{code: string, params?: Record<string, unknown>}} Failure
 * @typedef {{row: "rules"|"second", used: number, why: {code: string, params?: Record<string, unknown>}}} Proof
 * @typedef {{cmPerPx: number, scaleTapped: boolean, refHeightCm: number, heightMeasured?: boolean, tiltDeg?:
 *   number|null, byHeight?: boolean, size?: {sure: boolean, gapCm: (lowY: number, highY: number, handNear:
 *   boolean|null) => number}|null, lens?: {focalPx: number, horizonY: number}|null}} Context lens: the focal length and
 *   the row of the horizon in the picture, null when the phone gave no tilt; tiltDeg: how far the phone was tilted,
 * null
 *   when it did not say; heightMeasured: refHeightCm was measured by the camera, so it can check the sheet
 */
/**
 * @typedef {object} Analysis  what the steps find out, one after the other
 * @property {Context} ctx
 * @property {number} cm  cm per picture pixel
 * @property {Row[]} rows
 * @property {Record<string, number|null>} numbers  kept with the attempt, for tracing a result
 * @property {Reason[]} reasons  why the result is amber
 * @property {{a: number, b: number, lift: number}} jump  first and last row in the air, how high the ankles were (px)
 * @property {number} takeT
 * @property {number} landT
 * @property {Row[]} reach  the frames of the standing reach
 * @property {number} reachTip
 * @property {number} driftCm
 * @property {boolean} reachSure
 * @property {number|null} floorCm  how far the feet moved toward or away from the phone
 * @property {number|null} stepCm  how far they moved sideways
 * @property {{cm: number, apexNear: number, horizonY: number}|null} drift
 * @property {number} apex  the highest fingertip
 * @property {number} jumpCm
 * @property {number|null} armCm  how much longer the arm was in the air than at the standing reach
 */

const r1 = (/** @type {number|null} */ v) => (v === null ? null : Math.round(v * 10) / 10);
const seen = (/** @type {Array<number|null>} */ v) => v.filter(/** @returns {x is number} */ x => x !== null);

/** The rows around the time in the air in which the fingertip was seen. @param {Analysis} a */
const rowsAtTop = a =>
  a.rows.filter(r => r.tip !== null && r.t >= a.takeT - TOP_BEFORE_MS && r.t <= a.landT + TOP_AFTER_MS);

/**
 * The jump reach: the middle of the three highest fingertips, so one spike frame cannot set it.
 * @param {Analysis} a
 * @returns {Failure|null}
 */
function findTop(a) {
  const inAir = a.rows.slice(a.jump.a, a.jump.b + 1);
  const around = seen(rowsAtTop(a).map(r => r.tip));
  const tips = around.length ? around : seen(inAir.map(r => r.tip));
  if (!tips.length) return { code: "VJ_TIP_NOT_VISIBLE" };
  const top3 = tips.sort((x, y) => x - y).slice(0, 3);
  a.apex = top3.length >= 3 ? top3[1] : top3[0];
  return null;
}

/** Jump reach - standing reach. @param {Analysis} a @returns {Failure|null} */
function measureJump(a) {
  const { ctx, cm, numbers, apex, reachTip, reach } = a;
  // Nearer to the phone everything is further from the horizon in the picture: the fingertip at the top is put back to
  // the distance of the standing reach
  const fix = a.floorCm !== null && a.floorCm > JA_FLOOR_AMBER_CM ? a.drift : null;
  const apexThere = fix ? fix.horizonY + (apex - fix.horizonY) / fix.apexNear : apex;
  if (fix) numbers.depthFixCm = r1((apexThere - apex) * cm);
  // With the size from the athlete's height the two lines are put at the distance of the raised hand, with the phone's
  // tilt (src/tests/shared/standingSize.js)
  const sides = reach.map(r => r.near).filter(v => v !== null);
  const handNear = sides.length ? sides.filter(v => v).length * 2 >= sides.length : null;
  a.jumpCm = ctx.size ? ctx.size.gapCm(reachTip, apexThere, handNear) : (reachTip - apexThere) * cm;
  numbers.reachY = r1(reachTip);
  numbers.topY = r1(apex);
  numbers.handNear = handNear === null ? null : handNear ? 1 : 0;
  const off = (/** @type {Row} */ r) => Math.abs(/** @type {number} */ (r.tip) - apex);
  const top = rowsAtTop(a).reduce((p, r) => (off(r) < off(p) ? r : p));
  numbers.topMs = top.t;
  numbers.topCamY = top.cam;
  numbers.holdFromMs = reach[0].t;
  numbers.holdToMs = reach[reach.length - 1].t;
  numbers.jumpCm = r1(a.jumpCm);
  if (!(a.jumpCm > 0)) return { code: "VJ_REACH_NOT_ABOVE" };
  numbers.ankleCm = r1(a.jump.lift * cm);
  numbers.flightCm = r1(((G * ((a.landT - a.takeT) / 1000) ** 2) / 8) * 100);
  return null;
}

/**
 * The arm as long at the standing reach as in the jump? Shorter there says it was not fully stretched, and the jump
 * reads
 * too high by the difference.
 * @param {Analysis} a @returns {null}
 */
function compareArms(a) {
  const armAt = (/** @type {Row[]} */ list) => {
    const v = seen(list.map(r => r.arm));
    return v.length ? median(v) : null;
  };
  const nearTop = a.apex + JA_REACH_BAND_CM / a.cm;
  const atReach = armAt(a.reach);
  const inAir = armAt(rowsAtTop(a).filter(r => /** @type {number} */ (r.tip) <= nearTop));
  a.armCm = atReach !== null && inAir !== null ? (inAir - atReach) * a.cm : null;
  a.numbers.armShortCm = r1(a.armCm);
  if (a.armCm !== null && Math.abs(a.armCm) > JA_ARM_STRETCH_CM)
    a.reasons.push({ code: "VJ_ARM_LENGTH", params: { cm: Math.round(Math.abs(a.armCm)) } });
  return null;
}

/**
 * The sheet and the athlete at the same distance? The body measured with the sheet against the height the camera
 * measured
 * in Test 1.
 * @param {Analysis} a
 */
function compareBody({ ctx, reach, cm, numbers, reasons }) {
  if (!ctx.scaleTapped || !ctx.heightMeasured) return;
  const stand = reach.map(r => r.body).filter(b => b > 0);
  const off = stand.length ? (median(stand) * cm) / (JA_BODY_SHARE * ctx.refHeightCm) - 1 : 0;
  numbers.bodyOffPct = Math.round(off * 1000) / 10;
  if (off > JA_BODY_BIGGER_MAX || off < -JA_BODY_SMALLER_MAX)
    reasons.push({ code: "VJ_SCALE_BODY_DISAGREE", params: { pct: Math.round(Math.abs(off) * 100) } });
}

/** Side-on to the phone from the standing reach to the landing? @param {Analysis} a */
function checkSide({ rows, reach, landT, numbers, reasons }) {
  const span = rows.filter(r => r.t >= reach[0].t && r.t <= landT && r.side !== null);
  const share = span.length ? span.filter(r => r.side === true).length / span.length : null;
  numbers.sideShare = share === null ? null : Math.round(share * 100) / 100;
  if (share !== null && share < MIN_SIDE_ON_SHARE) reasons.push({ code: "NOT_SIDE_ON", params: { share } });
}

/**
 * The measured height is the ruler; amber only when it was not measured, or the standing pictures do not give a sure
 * size.
 * @param {Analysis} a
 */
function checkRuler({ ctx, reasons }) {
  if (!ctx.byHeight) {
    const cm = Math.round(ctx.refHeightCm * 10) / 10;
    if (!ctx.scaleTapped) reasons.push({ code: "NO_TAPE_REFERENCE", params: { cm } });
    return;
  }
  if (!ctx.heightMeasured) reasons.push({ code: "NO_TAPE_REFERENCE_AGE", params: { cm: Math.round(ctx.refHeightCm) } });
  if (!ctx.size || !ctx.size.sure) reasons.push({ code: "VJ_SIZE_UNSURE" });
}

/** @param {Analysis} a @returns {null} */
function checkSize(a) {
  compareBody(a);
  checkSide(a);
  checkRuler(a);
  return null;
}

/**
 * How near the checks came to their limits. Each brings the words for an instructor, used when it comes close and costs
 * points (src/scoring/confidenceMeter.js). The time in the air is added by src/tests/vertical-jump/read.js: it needs
 * the
 * whole body.
 * @param {Analysis} a @returns {Proof[]}
 */
function proofOf({ armCm, floorCm, stepCm }) {
  const proof = /** @type {Proof[]} */ ([]);
  if (armCm !== null) {
    const params = { cm: Math.abs(armCm), maxCm: JA_ARM_STRETCH_CM };
    proof.push({ row: "second", used: armCm / JA_ARM_STRETCH_CM, why: { code: "VJ_NEAR_ARM", params } });
  }
  if (floorCm !== null && stepCm !== null) {
    const floorUsed = floorCm / JA_FLOOR_AMBER_CM;
    const stepUsed = stepCm / JA_STEP_AMBER_CM;
    const params =
      floorUsed > stepUsed ? { cm: floorCm, maxCm: JA_FLOOR_AMBER_CM } : { cm: stepCm, maxCm: JA_STEP_AMBER_CM };
    proof.push({ row: "rules", used: Math.max(floorUsed, stepUsed), why: { code: "VJ_NEAR_SPOT", params } });
  }
  return proof;
}

/** In this order; the first that fails ends the reading. */
const STEPS = [
  findJump,
  findReach,
  checkShake,
  checkHeels,
  checkSpot,
  checkArm,
  findTop,
  measureJump,
  compareArms,
  checkSize,
];

/**
 * @param {Frame[]} frames
 * @param {Context} ctx
 * @returns {{ok: true, value: number, reasons: Reason[], method: Reason, proof: Proof[], numbers: Record<string,
 *   number|null>} | {ok: false, code: string, params?: Record<string, unknown>, numbers: Record<string, number|null>}}
 */
export function analyzeJump(frames, ctx) {
  const rows = rowsOf(frames);
  /** @type {Record<string, number|null>} */
  const numbers = {
    frames: frames.length,
    usable: rows.length,
    durationMs: rows.length > 1 ? Math.round(rows[rows.length - 1].t - rows[0].t) : 0,
  };
  if (rows.length < 12) return { ok: false, code: "VJ_NO_JUMP", params: {}, numbers };
  const a = /** @type {Analysis} */ ({ ctx, cm: ctx.cmPerPx, rows, numbers, reasons: /** @type {Reason[]} */ ([]) });
  for (const step of STEPS) {
    const failure = step(a);
    if (failure) return { ok: false, code: failure.code, params: failure.params ?? {}, numbers };
  }
  const jumpCm = Math.round(a.jumpCm * 10) / 10;
  const ankleCm = Math.round(a.jump.lift * a.cm * 10) / 10;
  const flightMs = Math.round(a.landT - a.takeT);
  return {
    ok: true,
    value: jumpCm,
    reasons: a.reasons,
    proof: proofOf(a),
    method: { code: "METHOD_VJUMP", params: { jumpCm, ankleCm, flightMs } },
    numbers,
  };
}
