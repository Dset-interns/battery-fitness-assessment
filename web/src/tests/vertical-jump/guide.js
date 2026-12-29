// The guided steps of the vertical jump: scale -> side-on -> arm up -> hold still (timer) -> jump -> landed ->
// done. Pure: the page feeds one sample per analysed frame and shows the phase, the message key and the timer.
// Nothing here scores a jump: the scoring is frozen against the measurement tag; this only tells the athlete what
// to do next and when the standing reach has been held long enough (the handbook's "standing reach", then the
// jump: Test 4, ruling C21). The thresholds that already exist in src/tests/vertical-jump/measure.js are imported, not
// copied.
import { SIDE_ON_MAX_SHOULDER_RATIO } from "../shared/sideOn.js";
import { VJ_HEEL_RAISE_MAX_CM } from "./measure.js";
import { STANDING_REACH_HOLD_MS, STANDING_REACH_MAX_DRIFT_CM } from "./standingReach.js";
import { NOSE_TO_SOLE, ROOM_ARM, ROOM_JUMP_CM } from "./sample.js";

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
 * @param {ReturnType<typeof import("./sample.js").jumpSample>} s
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
