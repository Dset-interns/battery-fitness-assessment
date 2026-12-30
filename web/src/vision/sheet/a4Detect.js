// What the sheet finders share: the shape of an A4 sheet, and when several pictures of it agree. The sheet itself
// is found in a4Find.js. Pure: numbers in, numbers out.

/** The side ratio of an A4 sheet. */
export const A4_RATIO = 29.7 / 21.0;

/** @typedef {{x: number, y: number}} Pt */
/**
 * @typedef {{ok: true, corners: Pt[], ends: [Pt, Pt], longPx: number, shortPx: number, ratio: number, fill:
 *   number, score: number}} Found
 */

/**
 * Several pictures of the sheet count only when they agree (the sheet did not move and is not a
 * passing shape).
 * @param {Found[]} found
 * @param {number} w the picture's width, for the agreement tolerance
 * @returns {Found|null}
 */
export function agree(found, w) {
  if (found.length < 2) return null;
  const tol = 0.02 * w;
  const mid = (/** @type {Found} */ f) => ({ x: (f.ends[0].x + f.ends[1].x) / 2, y: (f.ends[0].y + f.ends[1].y) / 2 });
  const ref = found[0];
  const m0 = mid(ref);
  return found.every(f => Math.hypot(mid(f).x - m0.x, mid(f).y - m0.y) <= tol && Math.abs(f.longPx - ref.longPx) <= tol)
    ? ref
    : null;
}
