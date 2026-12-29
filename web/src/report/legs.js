// The 4 x 10 m shuttle's legs for the report card, the PDF and the pilot CSV. KHOJ Test 8 asks for the total time;
// the four legs (out, back, out, back) are shown beside it so an assessor can see where the time went. Pure: no
// DOM.

/** Four positive finite numbers (seconds)? @param {unknown} legs @returns {legs is number[]} */
export function validLegs(legs) {
  return (
    Array.isArray(legs) && legs.length === 4 && legs.every(x => typeof x === "number" && Number.isFinite(x) && x > 0)
  );
}

/** @param {number} x @returns {string} */
const two = x => x.toFixed(2);

/**
 * The legs as rows for display: number, whether it is the run out to the far line (odd legs) or back to the
 * start line, and the time to two decimals, and the total (their sum, to two decimals). Null when the legs are
 * not usable.
 * @param {unknown} legs
 * @returns {{legs: Array<{n: number, out: boolean, time: string}>, total: string} | null}
 */
export function legRows(legs) {
  if (!validLegs(legs)) return null;
  return {
    legs: legs.map((s, i) => ({ n: i + 1, out: i % 2 === 0, time: two(s) })),
    total: two(legs.reduce((a, b) => a + b, 0)),
  };
}

/** One CSV cell: the four legs joined with "+", or empty. @param {unknown} legs @returns {string} */
export function legsCell(legs) {
  return validLegs(legs) ? legs.map(two).join("+") : "";
}
