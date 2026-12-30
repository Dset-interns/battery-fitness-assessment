// When the next sync run starts. Pure (the clock is passed in); the page only starts a timer with the number given
// here.
//
// The target is "an offline queue syncs within 30 s of reconnection" (owner checklist U-SYNC.12, Final Submission
// Requirements 4.2.5). queue.js `reconnected` brings the items that waited for the network forward to a random
// moment within RECONNECT_SPREAD_MS (15 s) after the online event. One run a second later cannot reach the ones
// later than that, so:
// - the phone also runs once just after the end of the spread (reconnectRuns), and
// - every run that ends "partial" schedules the next one at the moment the next waiting item is due, never later
// than the 30 s timer (delayAfterRun). So the longest wait after the connection returns is RECONNECT_SPREAD_MS +
// ONLINE_FIRST_RUN_MS, about 16 s, whatever the phase of the 30 s timer.
import { RECONNECT_SPREAD_MS } from "./queue.js";
/** @typedef {import("./queue.js").Item} Item */

/** How often an online phone looks for something unsent. Own design (docs/development/TUNABLES.md, sync). */
export const SYNC_TICK_MS = 30_000;

/** The first run after the online event: a moment for the network to settle. Own design. */
export const ONLINE_FIRST_RUN_MS = 1_000;

/** The shortest wait before a follow-up run. Own design. */
export const MIN_RERUN_MS = 1_000;

/** The delays, from the online event, of the runs the page starts. @returns {number[]} */
export function reconnectRuns() {
  return [ONLINE_FIRST_RUN_MS, RECONNECT_SPREAD_MS + ONLINE_FIRST_RUN_MS];
}

/**
 * After a run: when should the next one start, in ms from now? null when the timers already in place are enough.
 * @param {{outcome: "offline"|"stopped"|"auth"|"done"|"partial", queue: Item[], now: number}} o
 * @returns {number|null}
 */
export function delayAfterRun({ outcome, queue, now }) {
  if (outcome !== "partial") return null;
  // Only an item whose time is still AHEAD asks for a follow-up. One that is already due and was left behind (for
  // instance a video skipped while the key was refused) would give a wait of 0 and a rerun every MIN_RERUN_MS for
  // ever: the 30 s timer picks those up.
  const ahead = queue
    .filter(i => i.state === "waiting" && typeof i.notBefore === "number" && /** @type {number} */ (i.notBefore) > now)
    .map(i => /** @type {number} */ (i.notBefore) - now);
  if (!ahead.length) return null;
  return Math.min(Math.max(Math.min(...ahead), MIN_RERUN_MS), SYNC_TICK_MS);
}
