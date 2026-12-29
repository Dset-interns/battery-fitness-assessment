// Number formats the handbook asks for (units and precision), as functions, so the report, the audit text and the
// CSV agree.

/**
 * Minutes and seconds: the time rounded to the whole second first, then split, so the seconds never read 60
 * (119.7 s is 2:00, not 1:60). KHOJ Test 10: the 800 m time is recorded in minutes and seconds.
 * @param {number|null|undefined} seconds
 * @returns {string} m:ss, or "" when the value is not a finite non-negative number
 */
export function formatMinSec(seconds) {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return "";
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
