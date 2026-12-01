// Which attempt counts as the score (KHOJ: the best of the permitted attempts). Pure.

/** The tests where a lower number is better: the three timed runs (30 m and 4 x 10 m in seconds, the 800 m in seconds). */
export const LOWER_IS_BETTER = Object.freeze(["sprint_30m", "shuttle_run", "endurance_run"]);

/**
 * The best of the valid attempts: the latest for Height (a re-measure replaces the earlier reading), the lowest time for the timed runs,
 * and the highest value for everything else (reach, jumps, ball, sit-ups). Ties keep the earlier attempt.
 * @template {{valid?: boolean, value?: number|null}} A
 * @param {string} testKey
 * @param {A[]} attempts all attempts, in the order made
 * @returns {A|null} null when no attempt is valid with a number
 */
export function bestAttempt(testKey, attempts) {
  const ok = /** @type {Array<A & {value: number}>} */ (attempts.filter(a => a && a.valid && typeof a.value === "number" && Number.isFinite(a.value)));   // the filter keeps only attempts with a number
  if (!ok.length) return null;
  if (testKey === "height") return ok[ok.length - 1];
  const lower = LOWER_IS_BETTER.includes(testKey);
  return ok.reduce((b, c) => ((lower ? c.value < b.value : c.value > b.value) ? c : b), ok[0]);
}
