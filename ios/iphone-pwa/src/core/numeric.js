// Moved unchanged from ios/iphone-pwa/index.html by tools/refactor/extract_core_situps.py (task A1).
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
