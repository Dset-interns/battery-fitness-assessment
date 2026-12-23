// A phone on a stand is never exactly level. Tilted up or down by a few degrees, it sees the top and the bottom of a flat wall at different scales (the rows are spread by the angle),
// so a sheet stuck high on the wall gives a scale that is wrong for the whole body: seen on a rod that read 107 cm, about 7%, for a phone tilted about 5 degrees. The tilt sensor gives the
// pitch; every row is put back to the row a level camera would show (the same mapping the page uses for the sticky mark, levelRow) and the scale is taken there.
// Pure: numbers in, numbers out.

/** Focal length in picture pixels for the 35 mm equivalent used by the page (portrait or landscape). */
export const focalPx = (/** @type {number} */ W, /** @type {number} */ H) => H / (H >= W ? (34.61 / 25.4) : (25.96 / 25.4));

/**
 * The row a level camera would show for a row seen with the camera pitched up by pitchDeg (up = +).
 * @param {number} y @param {number} pitchDeg @param {number} W @param {number} H
 */
export function levelRowOf(y, pitchDeg, W, H) {
  if (!pitchDeg) return y;
  const f = focalPx(W, H), elev = Math.atan((H / 2 - y) / f) + pitchDeg * Math.PI / 180;
  return H / 2 - f * Math.tan(elev);
}

/**
 * The scale (cm per picture pixel) to use for a body that spans yTop to ySole now, from a sheet set at pitch0 and the phone pitched at pitchNow.
 * @param {{refCm: number, ends: Array<{x: number, y: number}>, rawPx: number, pitch0: number}} ref  the sheet: its length, the two ends (picture px), the length in px now stored, the pitch when set
 * @param {number} pitchNow @param {number} yTop @param {number} ySole @param {number} W @param {number} H
 * @param {{headCm: number, heelCm: number}} [front]  how far in front of the sheet's wall the top of the head and the heels are: what is nearer looks bigger, so without this a body reads too tall
 * @returns {number|null}  null when it cannot be worked out (the caller keeps the plain scale)
 */
export function levelScale(ref, pitchNow, yTop, ySole, W, H, front = { headCm: 0, heelCm: 0 }) {
  if (!ref || !Array.isArray(ref.ends) || ref.ends.length !== 2 || !Number.isFinite(pitchNow) || !Number.isFinite(ref.pitch0) || !(ySole > yTop)) return null;
  if (Math.abs(pitchNow) > 25 || Math.abs(ref.pitch0) > 25) return null;
  const [a, b] = ref.ends, rawLen = Math.hypot(b.x - a.x, b.y - a.y);
  if (!(rawLen > 0) || !(ref.rawPx > 0)) return null;
  const dyL = levelRowOf(b.y, ref.pitch0, W, H) - levelRowOf(a.y, ref.pitch0, W, H), levelLen = Math.hypot(b.x - a.x, dyL) * (ref.rawPx / rawLen);
  if (!(levelLen > 0)) return null;
  // each part from the level line through the lens, at its own distance
  const dist = focalPx(W, H) * ref.refCm / levelLen, top = H / 2 - levelRowOf(yTop, pitchNow, W, H), bottom = levelRowOf(ySole, pitchNow, W, H) - H / 2;
  const span = top * (1 - front.headCm / dist) + bottom * (1 - front.heelCm / dist);
  if (!(span > 0)) return null;
  return (ref.refCm / levelLen) * (span / (ySole - yTop));
}

/**
 * The length of a segment between two picture points as a level camera would see it (picture px).
 * @param {{x: number, y: number}} a @param {{x: number, y: number}} b @param {number} pitchDeg @param {number} W @param {number} H
 */
export const levelLen = (a, b, pitchDeg, W, H) => Math.hypot(b.x - a.x, levelRowOf(b.y, pitchDeg, W, H) - levelRowOf(a.y, pitchDeg, W, H));

/**
 * The length in cm between two dots, from the sheet that set the scale, with the tilt put right. Null when the tilt is not known at both times (the caller then uses the plain scale).
 * @param {{refCm: number, ends: Array<{x: number, y: number}>, rawPx: number, pitch0: number}} ref
 * @param {{x: number, y: number}} p @param {{x: number, y: number}} q @param {number} pitchNow @param {number} W @param {number} H
 * @returns {number|null}
 */
export function levelLengthCm(ref, p, q, pitchNow, W, H) {
  if (!ref || !Array.isArray(ref.ends) || ref.ends.length !== 2 || !Number.isFinite(pitchNow) || !Number.isFinite(ref.pitch0)) return null;
  const raw = Math.hypot(ref.ends[1].x - ref.ends[0].x, ref.ends[1].y - ref.ends[0].y), lvl = levelLen(ref.ends[0], ref.ends[1], ref.pitch0, W, H) * (ref.rawPx / (raw || 1));
  return lvl > 0 ? (ref.refCm / lvl) * levelLen(p, q, pitchNow, W, H) : null;
}
