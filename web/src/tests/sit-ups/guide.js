// Sit-ups: "go" is only given to an athlete who lies ready: flat on the back, knees bent, hands behind the neck,
// and stays so for a moment. It also says who the athlete is: the one who lies, and from then on the one whose
// hips are where theirs were; the partner at the feet is never taken. Pure: no DOM, no clock.
import { ray } from "../../vision/ray.js";
import { FLAT_TORSO_MAX_DEG, KNEE_AMBER_DEG, WRIST_EAR_MAX_RATIO } from "./counter.js";

/**
 * Lying ready for this long (ms) gives "ready", and this long after it "go"; a shorter slip than SLIP_MS does
 * not start it again. Own design.
 */
export const LIE_MS = 1500;
export const READY_MS = 1800;
export const SLIP_MS = 400;

/**
 * The knees may read this many degrees over the handbook's 90 before the start is held back: the live reading
 * is a few degrees off. The set itself is judged at 90. Own design.
 */
export const KNEE_SPARE_DEG = 10;

/**
 * Hands that are not seen for this long (ms) no longer hold the start back: from some sides the head hides
 * them. Hands seen away from the neck always do. Own design.
 */
export const HANDS_HIDDEN_MS = 4000;

/** Not lying ready after this long (s): the recording ends, nothing is counted, no attempt is used. Own design. */
export const WAIT_MOST_SEC = 30;

/**
 * The hips stay where they are in a sit-up: a person whose hips are further off than this share of the
 * athlete's back is somebody else. Own design.
 */
export const HIPS_NEAR = 0.6;

/** A back at most this steep (degrees) is somebody lying. Own design. */
const LYING_DEG = 35;

/** @typedef {"seen"|"flat"|"knees"|"hands"} Why  what is still missing */
/**
 * @typedef {{phase: "lie"|"ready"|"go", since: number|null, okAt: number|null, handsFrom: number|null, why:
 *   Why|null}} Guide
 */
/** @returns {Guide} */
export const newSitupGuide = () => ({ phase: "lie", since: null, okAt: null, handsFrom: null, why: "seen" });

/**
 * @param {Guide} g @param {{postureOk?: boolean, torsoDeg?: number, kneeDeg?: number, wristEar?:
 *   number|null}|null} f the live reading of the athlete (evalSitUps) @param {number} now ms
 * @returns {{guide: Guide, event: "ready"|"go"|"lost"|null}}
 */
export function stepSitupGuide(g, f, now) {
  if (g.phase === "go") return { guide: g, event: null };
  const seen = !!f && f.postureOk === true;
  const handsFrom = seen && f.wristEar === null ? (g.handsFrom ?? now) : null;
  /** @type {Why|null} */ const why = !seen
    ? "seen"
    : !(Number(f.torsoDeg) <= FLAT_TORSO_MAX_DEG)
      ? "flat"
      : !(Number(f.kneeDeg) <= KNEE_AMBER_DEG + KNEE_SPARE_DEG)
        ? "knees"
        : typeof f.wristEar === "number"
          ? f.wristEar > WRIST_EAR_MAX_RATIO
            ? "hands"
            : null
          : now - (handsFrom ?? now) < HANDS_HIDDEN_MS
            ? "hands"
            : null;
  if (why) {
    if (g.since !== null && g.okAt !== null && now - g.okAt < SLIP_MS)
      return { guide: { ...g, handsFrom }, event: null };
    return {
      guide: { phase: "lie", since: null, okAt: null, handsFrom, why },
      event: g.phase === "ready" ? "lost" : null,
    };
  }
  const since = g.since ?? now;
  const next = { ...g, since, okAt: now, handsFrom, why: null };
  if (g.phase === "lie" && now - since >= LIE_MS)
    return { guide: { ...next, phase: "ready", since: now }, event: "ready" };
  if (g.phase === "ready" && now - since >= READY_MS) return { guide: { ...next, phase: "go" }, event: "go" };
  return { guide: next, event: null };
}

/**
 * @typedef {{x: number, y: number, back: number}} Lock px: the middle of the athlete's hips, and the length of
 *   the back
 */
/** @param {any[]} lm @param {number} W @param {number} H @returns {Lock & {deg: number}} */
const hipsOf = (lm, W, H) => {
  const m = (/** @type {number} */ a, /** @type {number} */ b) => ({
    x: ((lm[a].x + lm[b].x) / 2) * W,
    y: ((lm[a].y + lm[b].y) / 2) * H,
  });
  const s = m(11, 12);
  const h = m(23, 24);
  return {
    ...h,
    back: Math.hypot(s.x - h.x, s.y - h.y),
    deg: (Math.atan2(Math.abs(s.y - h.y), Math.abs(s.x - h.x) + 1e-6) * 180) / Math.PI,
  };
};

/** @param {any[]} lm @param {number} W @param {number} H @returns {Lock} */
export const lockOn = (lm, W, H) => {
  const { x, y, back } = hipsOf(lm, W, H);
  return { x, y, back };
};

/**
 * Which of the people is the athlete: before the lock the one who lies flattest, after it the one with the hips
 * in the same place. -1: none of them.
 * @param {any[][]} people
 * @param {number} W
 * @param {number} H
 * @param {Lock|null} lock
 */
export function athleteOf(people, W, H, lock) {
  let best = -1;
  let least = lock ? HIPS_NEAR * lock.back : LYING_DEG;
  people.forEach((lm, i) => {
    const h = hipsOf(lm, W, H);
    const d = lock ? Math.hypot(h.x - lock.x, h.y - lock.y) : h.deg;
    if (d <= least) {
      least = d;
      best = i;
    }
  });
  return best;
}

/**
 * The points with the phone's tilt taken out, 0 to 1 as before; without a tilt reading as they are.
 * @template {{x: number, y: number}} P
 * @param {P[]} lm
 * @param {number} W
 * @param {number} H
 * @param {{fPx: number, pitchUp: number, roll: number}|null} cam
 * @returns {P[]}
 */
export function levelled(lm, W, H, cam) {
  if (!cam) return lm;
  const f = { fPx: cam.fPx, pitch: (cam.pitchUp * Math.PI) / 180, roll: (cam.roll * Math.PI) / 180, w: W, h: H };
  return lm.map(p => {
    const q = ray({ x: p.x * W, y: p.y * H }, f);
    return { ...p, x: 0.5 + (cam.fPx * q.x) / W, y: 0.5 + (cam.fPx * q.down) / H };
  });
}
