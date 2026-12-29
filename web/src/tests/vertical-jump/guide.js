// The guided steps of the vertical jump: scale -> side-on -> arm up -> hold still (timer) -> jump -> landed ->
// done. Pure: the page feeds one sample per analysed frame and shows the phase, the message key and the timer.
// Nothing here scores a jump: the scoring is frozen against the measurement tag; this only tells the athlete what
// to do next and when the standing reach has been held long enough (the handbook's "standing reach", then the
// jump: Test 4, ruling C21). The thresholds that already exist in src/tests/vertical-jump/measure.js are imported, not
// copied.
import { angleDeg } from "../../shared/geometry.js";
import { STANDING_REACH_HOLD_MS, STANDING_REACH_MAX_DRIFT_CM, VJ_HEEL_RAISE_MAX_CM } from "./measure.js";
import { SIDE_ON_MAX_SHOULDER_RATIO } from "../shared/sideOn.js";

/**
 * A condition (side-on, arm up) must hold this long before the guide moves on, so one good frame is not enough.
 * Invented; tune from the field days.
 */
/** How many of the latest standing readings of the heel are kept as the athlete's own flat stance. Provisional. */
export const GUIDE_HEEL_BASE_KEEP = 30;

/** A dip in a step's condition shorter than this (ms) does not start the step's count again. Provisional. */
export const GUIDE_STABLE_GAP_MS = 200;

export const GUIDE_STABLE_MS = 400;

/**
 * The timer the athlete sees while holding still: the handbook hold plus a margin: counted 3, 2, 1 (user, 28
 * Dec 2026).
 */
export const GUIDE_HOLD_MS = STANDING_REACH_HOLD_MS + 2000;

/**
 * After "jump", the ankles must rise this far (cm) to count as take-off, and come back within half of it to
 * count as landed. As the scoring: 3.2 cm.
 */
export const GUIDE_LIFT_CM = 3.2;

/**
 * A lost condition (side-on, arm up) must stay lost this long before the guide sends the athlete back a step,
 * so one noisy frame does not. Invented; tune from the field days.
 */
export const GUIDE_LOSS_GRACE_MS = 500;

/**
 * The heels must be seen up this long, in a row, before the hold timer starts again (the pose model's heel
 * point flickers by a few cm). Invented.
 */
export const GUIDE_HEEL_RESET_MS = 700;

/**
 * In the hold step the timer starts again when the fingertip has moved more than this far (cm), judged on a
 * 5-reading moving middle so one jittery frame does not count. The scoring's own limit is 3 cm; this is a
 * little looser. Provisional.
 */
export const GUIDE_HOLD_DRIFT_CM = 5;

/** After the timer started again, the reason stays on the screen this long (ms), so it can be read. Provisional. */
export const GUIDE_MSG_MS = 1800;

/** The recording goes on this long after landing, then the guide says done. */
export const GUIDE_AFTER_LANDING_MS = 1200;

/**
 * The jump must start within this long of "jump" (the scoring pairs the standing reach with a jump at most this
 * long after it).
 */
export const GUIDE_JUMP_WINDOW_MS = 5000;

/**
 * The feet must stay off the floor, and then on it again, for this long (ms) to count as a jump and a landing:
 * one jittery frame of the ankle point is not a jump. Provisional.
 */
export const GUIDE_AIR_MIN_MS = 120;

/**
 * In the hold step the shoulders may turn this many times further from side-on than at the start (raising the
 * arm turns them a little) before the athlete is sent back to turn. Provisional.
 */
export const GUIDE_SIDE_HOLD_FACTOR = 1.6;

/**
 * Before the arm goes up the athlete stands straight on the jump spot, arms down, this long (ms): the size is
 * read from it. The ankles may move this much meanwhile (cm). Own design.
 */
export const GUIDE_STAND_MS = 1000;
export const GUIDE_STAND_MOVE_CM = 4;

/**
 * Head and feet are inside the picture when the nose is under this share of it and the feet over that one. Own
 * design.
 */
export const HEAD_ROOM = 0.03;
export const FEET_EDGE = 0.985;

/** Room needed over the head for the raised hand (share of the height) and a jump (cm). Only a hint. Own design. */
export const ROOM_ARM = 0.3;
export const ROOM_JUMP_CM = 50;

/**
 * Nose to sole in the picture as a share of head to sole, side-on: 0.854, 0.863 and 0.874 in three recordings
 * of one person (28 Dec 2026). Only for the lines on the screen; the result is read from the outline.
 */
export const NOSE_TO_SOLE = 0.86;

const vis = (/** @type {any} */ lm, /** @type {number} */ i, m = 0.4) => !!lm[i] && (lm[i].visibility ?? 0) >= m;

/**
 * One reading of the body for the guide, from the raw pose points (normalised x, y) of the athlete. The side
 * nearer to the camera is the one with the clearer points; the far side is hidden behind it when the athlete
 * stands side-on, so nothing here needs both.
 * @param {Array<{x: number, y: number, visibility?: number}>} lm
 * @param {number} W picture width in px @param {number} H picture height in px
 * @returns {{present: boolean, sideOn: boolean|null, sideRatio: number|null, armUp: boolean, tipY: number|null,
 *   wristY?: number|null, heelRaisePx: number|null, footY: number|null, bodyPx: number|null, hipX?: number|null,
 *   hipY?: number|null, elbowDeg?: number|null, armPx?: number|null, handNear?: boolean|null, whole?: boolean,
 *   noseY?: number|null, soleY?: number|null}}
 */
export function jumpSample(lm, W, H) {
  const none = {
    present: false,
    sideOn: null,
    sideRatio: null,
    armUp: false,
    tipY: null,
    wristY: null,
    heelRaisePx: null,
    footY: null,
    bodyPx: null,
    hipX: null,
    hipY: null,
    elbowDeg: null,
    armPx: null,
    handNear: null,
    whole: false,
    noseY: null,
    soleY: null,
  };
  if (!lm || lm.length < 33) return none;
  const side = [
    [11, 13, 15, 19, 23, 27, 29, 31],
    [12, 14, 16, 20, 24, 28, 30, 32],
  ];
  const score = (/** @type {number[]} */ ids) => ids.reduce((s, i) => s + (lm[i]?.visibility ?? 0), 0) / ids.length;
  const near = score([11, 23, 25, 27]) >= score([12, 24, 26, 28]) ? side[0] : side[1];
  const [sh, , , , hip, ankI, heel, toe] = near;
  if (!vis(lm, sh, 0.45) || !vis(lm, hip, 0.45) || !vis(lm, ankI, 0.45)) return none;
  const Y = (/** @type {number} */ i) => lm[i].y * H;
  const bodyPx = Math.max(H * 0.22, Y(ankI) - Y(sh));
  const dx = Math.abs(lm[11].x - lm[12].x) * W;
  const shMidY = ((lm[11].y + lm[12].y) / 2) * H;
  const hipMidY = ((lm[23].y + lm[24].y) / 2) * H;
  const dy = Math.abs(hipMidY - shMidY);
  const torso = Math.hypot(((lm[11].x + lm[12].x) / 2 - (lm[23].x + lm[24].x) / 2) * W, dy);
  const sideRatio = torso > 1 ? dx / torso : null;
  const sideOn = sideRatio === null ? null : sideRatio <= SIDE_ON_MAX_SHOULDER_RATIO;
  // The raised arm may be either: side-on to the wall the dominant arm is usually the one nearer the wall, behind
  // the body from the camera, so its points are less clear (visibility from 0.3). The higher raised fingertip is
  // the one used.
  // is the raised hand on the side of the body nearer to the phone? It looks bigger there (src/tests/shared/standingSize.js)
  let handNear = /** @type {boolean|null} */ (null);
  let tipY = /** @type {number|null} */ (null);
  let wristY = /** @type {number|null} */ (null);
  let elbowDeg = /** @type {number|null} */ (null);
  // wristY: the wrist of the same arm, a bigger and steadier point than the fingertip, used only to tell whether
  // the hand is still
  let armPx = /** @type {number|null} */ (null);
  for (const [shI, wrI, ixI, elI] of [
    [11, 15, 19, 13],
    [12, 16, 20, 14],
  ]) {
    if (!vis(lm, wrI, 0.3) || !vis(lm, ixI, 0.3)) continue;
    if (Y(wrI) < Y(shI) - 0.22 * bodyPx && (tipY === null || Y(ixI) < tipY)) {
      tipY = Y(ixI);
      wristY = Y(wrI);
      handNear = shI === sh;
      armPx = Y(shI) - Y(ixI); // the raised arm from the shoulder to the fingertip, up the picture
      const q = (/** @type {number} */ i) => ({ x: lm[i].x * W, y: lm[i].y * H });
      // is this arm stretched? null: its elbow was not seen
      elbowDeg = vis(lm, elI, 0.3) ? angleDeg(q(shI), q(elI), q(wrI)) : null;
    }
  }
  const heelRaisePx = vis(lm, heel, 0.4) && vis(lm, toe, 0.4) ? Y(toe) - Y(heel) : null;
  const noseY = vis(lm, 0, 0.3) ? Y(0) : null;
  const soleY = Math.max(...[29, 30, 31, 32].map(Y));
  // head and feet both inside the picture
  const whole = noseY !== null && noseY > HEAD_ROOM * H && soleY < FEET_EDGE * H;
  return {
    present: true,
    handNear,
    whole,
    noseY,
    soleY,
    sideOn,
    sideRatio,
    armUp: tipY !== null,
    tipY,
    wristY,
    heelRaisePx,
    footY: Y(ankI),
    bodyPx,
    hipX: ((lm[23].x + lm[24].x) / 2) * W,
    hipY: Y(hip),
    elbowDeg,
    armPx,
  };
}

/**
 * @typedef {"scale"|"side"|"arm"|"hold"|"jump"|"landed"|"done"} Phase
 * @typedef {{standFoot: number|null, phase: Phase, since: number, okSince: number|null, badSince: number|null,
 *   holdFrom: number|null, tips: number[], base: number|null, baseFeet: number[], heelBase: number[], airSince:
 *   number|null, landedAt: number|null, jumpedAt: number|null, lostSince: number|null, heelSince: number|null,
 *   lastAt: number|null, msg: string|null, msgUntil: number, liftSince: number|null, groundSince: number|null}}
 *   GuideState
 */
/** @returns {GuideState} */
export function newGuide() {
  return {
    standFoot: null,
    phase: "scale",
    since: 0,
    okSince: null,
    badSince: null,
    holdFrom: null,
    tips: [],
    base: null,
    baseFeet: [],
    heelBase: [],
    airSince: null,
    landedAt: null,
    jumpedAt: null,
    lostSince: null,
    heelSince: null,
    lastAt: null,
    msg: null,
    msgUntil: 0,
    liftSince: null,
    groundSince: null,
  };
}

/**
 * Move the guide on by one sample.
 * @param {GuideState} g
 * @param {ReturnType<typeof jumpSample>} s
 * @param {number} now ms
 * @param {{scaleSet: boolean, cmPerPx: number, standFirst?: boolean}} cfg standFirst: the athlete first stands
 *   straight with the arms down, whole in the picture (the size comes from it)
 * @returns {{state: GuideState, phase: Phase, holdLeftMs: number|null, jumpLeftMs: number|null, why:
 *   string|null, hint: string|null}} why: what is missing now (a key), null when on track; hint: a soft advice
 *   that never holds the athlete back (side-on)
 */
export function stepGuide(g, s, now, cfg) {
  /** @type {GuideState} */
  let st = { ...g, tips: g.tips, baseFeet: g.baseFeet };
  const go = (/** @type {Phase} */ p) => {
    st = { ...newGuide(), phase: p, since: now, heelBase: st.heelBase };
  };
  // A step is passed after the condition has held GUIDE_STABLE_MS. A dip of up to GUIDE_STABLE_GAP_MS (one or two
  // frames of a flickering joint) does not start the count again.
  const stable = (/** @type {boolean} */ cond, forMs = GUIDE_STABLE_MS) => {
    if (!cond) {
      if (st.okSince === null) return false;
      if (st.badSince === null) st.badSince = now;
      if (now - st.badSince > GUIDE_STABLE_GAP_MS) {
        st.okSince = null;
        st.badSince = null;
      }
      return false;
    }
    st.badSince = null;
    if (st.okSince === null) st.okSince = now;
    return now - st.okSince >= forMs;
  };
  // Raising the arm turns the shoulders a little, so at the arm step the side-on limit is the same wider one the
  // hold step uses
  const sideLoose =
    s.sideRatio === null || s.sideRatio === undefined
      ? s.sideOn !== false
      : s.sideRatio <= SIDE_ON_MAX_SHOULDER_RATIO * GUIDE_SIDE_HOLD_FACTOR;
  let why = null;
  let holdLeft = null;
  let jumpLeft = null;
  // The athlete's own flat stance, from the readings before the arm went up: the heel point of a flat foot can
  // look several cm above the toe when the foot is turned a little towards the camera, so the heel check below
  // judges the CHANGE from this, not the raw reading
  if ((st.phase === "side" || st.phase === "arm") && s.present && !s.armUp && s.heelRaisePx !== null)
    st.heelBase = [...st.heelBase, s.heelRaisePx].slice(-GUIDE_HEEL_BASE_KEEP);
  if (st.phase === "scale") {
    if (!cfg.scaleSet) why = "scale";
    else go("side");
  }
  if (st.phase === "side" && cfg.standFirst) {
    const ok = s.present && s.sideOn !== false && !s.armUp && !!s.whole;
    const foot = s.footY;
    if (
      ok &&
      foot !== null &&
      (st.standFoot === null || Math.abs(foot - st.standFoot) * cfg.cmPerPx > GUIDE_STAND_MOVE_CM)
    ) {
      st.standFoot = foot;
      st.okSince = null;
      st.badSince = null;
    } // still walking: the second starts again
    if (stable(ok, GUIDE_STAND_MS)) go("arm");
    else why = !s.present ? "nobody" : !s.whole ? "whole" : s.sideOn === false ? "side" : s.armUp ? "down" : null;
  } else if (st.phase === "side") {
    if (stable(s.present && s.sideOn !== false)) go("arm");
    else why = !s.present ? "nobody" : "side";
  } else if (st.phase === "arm") {
    if (!s.present) {
      if (st.lostSince === null) st.lostSince = now;
      why = "nobody";
      if (now - st.lostSince >= GUIDE_LOSS_GRACE_MS) go("side");
    } else if (stable(s.armUp && sideLoose)) {
      st = { ...st, phase: "hold", since: now, okSince: null, holdFrom: now, tips: [], baseFeet: [] };
    } else why = s.armUp && !sideLoose ? "side" : "arm";
  }
  if (st.phase === "hold") {
    const dt = st.lastAt === null ? 0 : Math.max(0, now - st.lastAt);
    const hb = st.heelBase.length >= 3 ? [...st.heelBase].sort((a, b) => a - b)[st.heelBase.length >> 1] : null;
    const heelsDown =
      s.heelRaisePx === null ||
      (hb !== null
        ? (s.heelRaisePx - hb) * cfg.cmPerPx <= VJ_HEEL_RAISE_MAX_CM
        : s.heelRaisePx * cfg.cmPerPx <= 2 * VJ_HEEL_RAISE_MAX_CM);
    const turned =
      s.sideRatio !== null &&
      s.sideRatio !== undefined &&
      s.sideRatio > SIDE_ON_MAX_SHOULDER_RATIO * GUIDE_SIDE_HOLD_FACTOR;
    const lostNow = !s.present || !s.armUp || turned;
    const restart = (/** @type {string} */ key) => {
      st.holdFrom = now;
      {
        const w = s.wristY ?? s.tipY ?? null;
        st.tips = w === null ? [] : [w];
      }
      st.baseFeet = s.footY === null ? [] : [s.footY];
      st.msg = key;
      st.msgUntil = now + GUIDE_MSG_MS;
    };
    if (lostNow) {
      // A short loss freezes the timer where it was (it does not run on, and it does not blank); a long one sends
      // the athlete back to raising the arm
      if (st.lostSince === null) st.lostSince = now;
      st.holdFrom = /** @type {number} */ (st.holdFrom) + dt;
      why = !s.present ? "nobody" : turned ? "side" : "arm";
      if (now - st.lostSince >= GUIDE_LOSS_GRACE_MS) {
        go(!s.present || turned ? "side" : "arm");
      }
    } else {
      st.lostSince = null;
      st.tips = [...st.tips, /** @type {number} */ (s.wristY ?? s.tipY)];
      st.baseFeet = [...st.baseFeet, /** @type {number} */ (s.footY)];
      if (!heelsDown) {
        if (st.heelSince === null) st.heelSince = now;
        why = "heels";
        if (now - st.heelSince >= GUIDE_HEEL_RESET_MS) {
          restart("heels");
          st.heelSince = null;
        }
      } else st.heelSince = null;
      // The hand has drifted when the middle of the last 5 readings is far from the middle of the first 5: one
      // jittery frame, or a small wobble, does not restart the timer
      if (st.tips.length >= 10) {
        const mid = (/** @type {number[]} */ a) => [...a].sort((x, y) => x - y)[2];
        const first = mid(st.tips.slice(0, 5));
        const last = mid(st.tips.slice(-5));
        if (Math.abs(last - first) * cfg.cmPerPx > Math.max(GUIDE_HOLD_DRIFT_CM, STANDING_REACH_MAX_DRIFT_CM))
          restart("still");
      }
    }
    if (st.phase === "hold") {
      st.lastAt = now;
      if (!why && st.msg && now < st.msgUntil) why = st.msg;
      holdLeft = Math.max(0, GUIDE_HOLD_MS - (now - /** @type {number} */ (st.holdFrom)));
      if (holdLeft === 0 && !lostNow) {
        const f = [...st.baseFeet].sort((a, b) => a - b);
        st = { ...st, phase: "jump", since: now, base: f[Math.floor(f.length / 2)] };
      }
    }
  } else if (st.phase === "jump" || st.phase === "landed") {
    const lift = (st.base ?? 0) - (s.footY ?? st.base ?? 0);
    const thr = Math.max(GUIDE_LIFT_CM / cfg.cmPerPx, 0.026 * (s.bodyPx ?? 0));
    if (st.phase === "jump") {
      const up = s.footY !== null && lift > thr;
      if (up) {
        st.liftSince = st.liftSince ?? now;
        if (st.airSince === null && now - st.liftSince >= GUIDE_AIR_MIN_MS) {
          st.airSince = st.liftSince;
          st.jumpedAt = st.liftSince;
        }
      } else if (st.airSince === null) st.liftSince = null;
      if (st.airSince !== null) {
        if (lift < thr / 2) {
          st.groundSince = st.groundSince ?? now;
          if (now - st.groundSince >= GUIDE_AIR_MIN_MS) st = { ...st, phase: "landed", landedAt: now };
        } else st.groundSince = null;
      } else if (now - st.since > GUIDE_JUMP_WINDOW_MS) {
        go("arm");
        why = "late";
      }
      if (st.phase === "jump" && st.airSince === null) jumpLeft = Math.max(0, GUIDE_JUMP_WINDOW_MS - (now - st.since));
    } else if (now - /** @type {number} */ (st.landedAt) >= GUIDE_AFTER_LANDING_MS) st = { ...st, phase: "done" };
  }
  return {
    state: st,
    phase: st.phase,
    holdLeftMs: holdLeft,
    jumpLeftMs: jumpLeft,
    why,
    hint:
      s.present && s.sideOn === false && st.phase !== "scale"
        ? "side"
        : cfg.standFirst &&
            st.phase === "side" &&
            s.noseY &&
            s.soleY &&
            s.whole &&
            s.noseY * cfg.cmPerPx < (ROOM_ARM * (s.soleY - s.noseY) * cfg.cmPerPx) / NOSE_TO_SOLE + ROOM_JUMP_CM
          ? "room"
          : null,
  };
}

/**
 * The part of the recording that is read again after it: from this long before the hold begins to this long
 * after the landing. Invented; the standing reach and the jump both sit inside it.
 */
export const READ_BEFORE_HOLD_MS = 300;

export const READ_AFTER_LANDING_MS = 600;

/** The standing second is read from this long before its end (ms). */
export const READ_STAND_MS = 1100;

/**
 * The read starts at most this long (ms) before the hold, at the moment the athlete was standing ready with the
 * arm down: that stance is the baseline for the heel check. Provisional.
 */
export const READ_ARM_BEFORE_MAX_MS = 4000;

/**
 * Which part of the clip to read, from the times the guide noted (all in the same clock; the first sample of
 * the recording is time zero of the clip). The part before the jump step is read on every third frame; from the
 * start of the "jump" step to the landing, on every frame.
 * @param {{start: number|null, stand?: number|null, arm?: number|null, hold: number|null, jump: number|null,
 *   landed: number|null}} marks start: the first sample's time; arm: when the athlete stood ready with the arm
 *   down; hold, jump: when the last hold and the jump step began; landed: when the landing was seen
 * @param {number} clipMs the length of the clip (0 when not known)
 * @returns {{fromMs: number, strideUntilMs: number, toMs: number}|null} null: read the tail of the clip (the
 *   guide never saw a hold and a landing)
 */
export function readWindow(marks, clipMs) {
  if (marks.start === null || marks.hold === null || marks.landed === null || marks.landed <= marks.hold) return null;
  const early =
    marks.arm !== undefined && marks.arm !== null && marks.arm < marks.hold
      ? Math.max(marks.arm, marks.hold - READ_ARM_BEFORE_MAX_MS)
      : marks.hold;
  const stand =
    marks.stand !== undefined && marks.stand !== null && marks.stand < marks.hold
      ? marks.stand - READ_STAND_MS
      : Infinity; // the size is read from the athlete standing there
  const fromMs = Math.max(0, Math.min(early - READ_BEFORE_HOLD_MS, stand) - marks.start);
  const jumpMs = marks.jump !== null && marks.jump > marks.hold ? marks.jump - marks.start : marks.hold - marks.start;
  const toMs = marks.landed - marks.start + READ_AFTER_LANDING_MS;
  if (clipMs && fromMs >= clipMs) return null;
  return { fromMs, strideUntilMs: Math.max(fromMs, jumpMs), toMs: clipMs ? Math.min(clipMs, toMs) : toMs };
}
