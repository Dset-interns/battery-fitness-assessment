// The broad jump's ground line: the row of the picture where the athlete's feet touch the ground, in the lane.
// The first source is the athlete: the bottom of the heels and toes while they stand still (no wall is needed, so it works on an open ground).
// The A4 sheet's bottom edge (it stands in the lane) is the cross-check, and the source when nobody stands there.
// A floor edge (a wall meeting the floor) is only a place the dragged line snaps to: a wall stands behind the lane, so its edge is higher in the
// picture than the lane's ground and is never taken as the ground line by itself.
// Pure: numbers in, numbers out.

/** The last this many standing samples of the feet's row are used (about 1 s of preview). Provisional: own design. */
export const GROUND_HEEL_N = 15;
/** Still: those samples spread over at most this share of the picture height. Provisional: own design. */
export const GROUND_HEEL_SPREAD = 0.012;
/** The feet's row and the sheet's bottom edge may differ by this share of the picture height before the ground line counts as unsure.
 * About 25 px of 1280, which is roughly 30 cm of depth with the phone 3.5 m away at hip height. Provisional: own design, tune from the field. */
export const GROUND_AGREE_SHARE = 0.02;

/**
 * The feet's row from the recent standing samples, or null when there are too few or they move too much.
 * @param {Array<{y: number, still: boolean}>} samples  y as a share of the picture height, newest last
 * @returns {{y: number, spread: number, n: number}|null}
 */
export function heelRow(samples) {
  const s = samples.filter(q => q.still && Number.isFinite(q.y)).slice(-GROUND_HEEL_N);
  if (s.length < GROUND_HEEL_N) return null;
  const v = s.map(q => q.y).sort((a, b) => a - b), spread = v[v.length - 1] - v[0];
  if (spread > GROUND_HEEL_SPREAD) return null;
  return { y: v[v.length >> 1], spread, n: s.length };
}

/**
 * The ground line and where it came from: a line the assessor dragged first, then the feet, then the sheet's bottom edge. With both the feet and the
 * sheet seen, they are compared: agree false means the result is amber (the sheet may stand out of the lane, or the feet were misread).
 * @param {{manual: number|null, heel: number|null, sheet: number|null}} o  rows as shares of the picture height
 * @returns {{y: number|null, source: "manual"|"heel"|"sheet"|null, agree: boolean|null, off: number|null}}  off: |heel - sheet| as a share of the height
 */
export function pickGround({ manual, heel, sheet }) {
  const ok = (/** @type {number|null} */ v) => v !== null && Number.isFinite(v);
  const off = ok(heel) && ok(sheet) ? Math.abs(/** @type {number} */ (heel) - /** @type {number} */ (sheet)) : null;
  const agree = off === null ? null : off <= GROUND_AGREE_SHARE;
  if (ok(manual)) return { y: manual, source: "manual", agree, off };
  if (ok(heel)) return { y: heel, source: "heel", agree, off };
  if (ok(sheet)) return { y: sheet, source: "sheet", agree, off };
  return { y: null, source: null, agree, off };
}

/**
 * The take-off line moved with the ground line: the line runs along the tape at its slant (dx per dy, picture px), so a new ground row moves the place
 * where it is read along that slant.
 * @param {number} xShare  where the line crosses the old row (share of the width)
 * @param {number} slope  dx per dy in picture px
 * @param {number} fromY @param {number} toY  rows as shares of the height
 * @param {number} w @param {number} h  picture size in px
 */
export function slideAlongTape(xShare, slope, fromY, toY, w, h) {
  return xShare + (toY - fromY) * h * (slope || 0) / w;
}
