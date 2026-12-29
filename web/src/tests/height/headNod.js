// Height: is the student looking straight ahead? Chin up or chin down moves the highest point of the head, and so
// the height. The nose is in front of the ears, so nodding moves it up or down against them. A camera below the
// head also sees the nose higher than the ears (it is nearer), by an amount that follows from how far the head is
// above the camera's level; that part is taken out first. The two lengths are typical adult proportions, not
// measured on students, and the model places the ears to about a centimetre (5 degrees): this finds a clear nod,
// not a small one. The angle is saved with each attempt so the limit can be set from real recordings. Pure:
// numbers in, numbers out.

/**
 * The nose tip lies this far in front of the ears and this far below them when looking straight ahead (cm).
 * Estimates.
 */
export const NOSE_AHEAD_CM = 12;
export const NOSE_BELOW_CM = 2;

/**
 * A picture is not used when the head is nodded more than this (degrees, up or down). Provisional: own design,
 * tune from the field.
 */
export const HEAD_NOD_MAX_DEG = 15;

/**
 * @param {{noseY: number, earY: number, cmPerPx: number, fPx: number, horizonY: number}} a rows in picture px;
 *   horizonY: the row level with the lens
 * @returns {number} degrees, chin down = +, chin up = -
 */
export function headNodDeg({ noseY, earY, cmPerPx, fPx, horizonY }) {
  const lowerCm = (noseY - earY) * cmPerPx + ((horizonY - noseY) * NOSE_AHEAD_CM) / fPx - NOSE_BELOW_CM;
  return (Math.asin(Math.max(-1, Math.min(1, lowerCm / NOSE_AHEAD_CM))) * 180) / Math.PI;
}
