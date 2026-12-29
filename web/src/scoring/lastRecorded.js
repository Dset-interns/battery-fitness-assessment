// The attempt just recorded, for the sheet shown after a recording. Display only: it scores nothing and changes
// nothing (the score stays in src/scoring/attempts.js and best.js). Pure: no DOM, no clock.
import { attemptsView } from "./attempts.js";
import { bestAttempt } from "./best.js";
/** @typedef {import("./attempts.js").Attempt} Attempt */
/** @typedef {import("./attempts.js").AttemptStatus} AttemptStatus */

/**
 * The attempt just recorded (the last one in the history), for the sheet shown after a recording. Field test 23
 * Dec 2026: the sheet showed the counted result instead, so a rejected attempt looked like a new green reading.
 * `saved` is true only when this attempt holds a valid value; `stillCounts` is the counted result when it is a
 * DIFFERENT attempt (the earlier reading that stands, or the best of the permitted attempts).
 * @param {string} testKey
 * @param {Attempt[]} history
 * @param {number} permitted
 * @param {number|null} [no] another attempt than the last one, opened from the list: a set-aside one then shows
 *   its own value
 * @returns {{no: number, attempt: Attempt, status: AttemptStatus, saved: boolean, stillCounts: Attempt|null,
 *   stillCountsNo: number|null}|null}
 */
export function lastRecorded(testKey, history, permitted, no = null) {
  const list = Array.isArray(history) ? history : [];
  if (!list.length) return null;
  const view = attemptsView(list, permitted);
  const last = (no && view.entries[no - 1]) || view.entries[view.entries.length - 1];
  const saved =
    last.status !== "technical" &&
    (no !== null || last.status !== "retaken") &&
    !!last.attempt.valid &&
    typeof last.attempt.value === "number";
  const best = bestAttempt(testKey, view.counted);
  const bestNo = best ? list.indexOf(best) + 1 : 0;
  const other = best && bestNo !== last.no;
  return {
    no: last.no,
    attempt: last.attempt,
    status: last.status,
    saved,
    stillCounts: other ? best : null,
    stillCountsNo: other ? bestNo : null,
  };
}
