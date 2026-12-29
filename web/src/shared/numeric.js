// Median, percentile and filters.
// Plain numeric helpers: no page, no state, no DOM.

/** @param {number[]} arr @returns {number} NaN when empty */
export function median(arr) {
  if (!arr.length) return NaN;
  const s = [...arr].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** The p-quantile (0..1) by nearest rank. @param {number[]} arr @param {number} p @returns {number} NaN when empty */
export function pct(arr, p) {
  if (!arr.length) return NaN;
  const s = [...arr].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
}

/** @param {number[]} arr @param {number} [k] window length @returns {number[]} */
export function medianFilter(arr, k = 5) {
  const h = k >> 1;
  return arr.map((_, i) => median(arr.slice(Math.max(0, i - h), Math.min(arr.length, i + h + 1))));
}

// Rounding for the number a reason shows. A reason says "X is over the limit L" or "X is under the limit L"; X is
// rounded away from the limit, to the precision the text shows, so that the shown X can never read as not past L
// (3.504 cm is stored as 3.51, not 3.50). Only the stored copy is rounded; the band is decided on the unrounded
// number. A float error beyond the 12th significant digit is not counted as being past the limit.

/**
 * @param {number} x
 * @param {number} d decimals
 * @returns {number} x rounded up to d decimals (a float error of the last digit is not counted)
 */
export function ceilTo(x, d = 2) {
  const k = 10 ** d;
  return Math.ceil(Number((x * k).toPrecision(12))) / k;
}

/** @param {number} x @param {number} d decimals @returns {number} x rounded down to d decimals */
export function floorTo(x, d = 2) {
  const k = 10 ** d;
  return Math.floor(Number((x * k).toPrecision(12))) / k;
}

/** Rounded to one decimal. @param {number} v */
export function round1(v) {
  return Number(v.toFixed(1));
}
