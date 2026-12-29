// Height: time to get ready. The measuring used to begin the moment a body passed the posture check, so a student
// still walking in was measured (24 Dec 2026: a picture taken sideways, looking down and mid-step was counted).
// Now a countdown starts once the student stands right; moving starts it again; only pictures after it count.
// Pure: the state and the clock go in, the new state comes out.

/**
 * The countdown (ms); a slip shorter than READY_SLIP_MS does not start it again (one unclear picture); after
 * it, the student may be out of position this long before it is asked for again. Own design.
 */
export const READY_MS = 3000;
export const READY_SLIP_MS = 400;
export const READY_LOST_MS = 1500;

/**
 * @typedef {{phase: "wait"|"count"|"go", since: number, okAt: number}} Ready since: when the countdown began;
 *   okAt: when the student was last seen standing right
 */
/** @returns {Ready} */
export const newReady = () => ({ phase: "wait", since: 0, okAt: -Infinity });

/**
 * @param {Ready} s
 * @param {boolean} ok the student stands right in this picture
 * @param {number} now ms
 * @returns {Ready}
 */
export function nextReady(s, ok, now) {
  const okAt = ok ? now : s.okAt;
  const gone = now - s.okAt; // gone: how long since the last good picture, this one not counted
  if (s.phase === "go") return !ok && gone > READY_LOST_MS ? { phase: "wait", since: 0, okAt } : { ...s, okAt };
  if (s.phase === "count" && gone <= READY_SLIP_MS)
    return { phase: ok && now - s.since >= READY_MS ? "go" : "count", since: s.since, okAt };
  return ok ? { phase: "count", since: now, okAt } : { phase: "wait", since: 0, okAt };
}

/**
 * The number to show: 3, 2, 1; null when there is no countdown.
 * @param {Ready} s
 * @param {number} now
 * @returns {number|null}
 */
export const readyLeft = (s, now) =>
  s.phase === "count" ? Math.max(1, Math.ceil((READY_MS - (now - s.since)) / 1000)) : null;
