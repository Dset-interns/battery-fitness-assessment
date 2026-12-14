// Keeps an A4 scale accurate by itself. The scale is set once by hand (two dots on the sheet), which is good to a few pixels, so it moves a few percent from one setting to the next.
// While the camera is only showing the picture (not recording) the sheet is found again and again (a4Detect.js); when several pictures give the same length, the median of them replaces
// the hand-set length. Pure: numbers in, numbers out. It never makes a scale from nothing and never follows a shape that is not the sheet that was set.

/** A4 long side, cm; only a scale set on this is refined. */
export const A4_LONG_CM = 29.7;
/** Pictures needed, how far apart they may be (share of their median), and how far from the saved length a sheet may be to count as the same sheet. Provisional. */
export const REFINE_MIN_SAMPLES = 5, REFINE_SPREAD_MAX = 0.03, REFINE_NEAR_SAVED = 0.12;
/** A change smaller than this share of the saved length is not worth writing. Provisional. */
export const REFINE_MIN_CHANGE = 0.005;
/** The sheet must be where it was set, within this share of the picture's width (when its place is known). Provisional. */
export const REFINE_PLACE_TOL = 0.05;

/**
 * @param {{refCm: number, refPx: number}|null} saved  the scale now in use
 * @param {Array<{longPx: number, mid: {x: number, y: number}}>} samples  sheets found in the live picture, lengths in the saved scale's picture pixels
 * @param {{mid: {x: number, y: number}, w: number}|null} [place]  where the sheet was set, and the picture width
 * @returns {{refPx: number, cmPerPx: number, n: number, changePct: number}|null}  the refined scale, or null to keep the saved one
 */
export function refineScale(saved, samples, place = null) {
  if (!saved || Math.abs(saved.refCm - A4_LONG_CM) > 0.05 || !(saved.refPx > 0)) return null;
  const ok = samples.filter(s => Number.isFinite(s.longPx) && Math.abs(s.longPx - saved.refPx) / saved.refPx <= REFINE_NEAR_SAVED
    && (!place || Math.hypot(s.mid.x - place.mid.x, s.mid.y - place.mid.y) <= REFINE_PLACE_TOL * place.w));
  if (ok.length < REFINE_MIN_SAMPLES) return null;
  const v = ok.map(s => s.longPx).sort((a, b) => a - b), med = v[Math.floor(v.length / 2)];
  if ((v[v.length - 1] - v[0]) / med > REFINE_SPREAD_MAX) return null;
  const change = Math.abs(med - saved.refPx) / saved.refPx;
  if (change < REFINE_MIN_CHANGE) return null;
  return { refPx: med, cmPerPx: saved.refCm / med, n: ok.length, changePct: Number((100 * (med - saved.refPx) / saved.refPx).toFixed(2)) };
}

/** The sheet is seen where it was set within this share of the picture width, and not changed in length by more than the near share: the camera has not moved. Provisional. */
export const STILL_PLACE_TOL = 0.02, STILL_NEAR = 0.06;

/**
 * Is the sheet still where it was set, the same length? Then the camera has not moved, whatever the whole-picture shift check said
 * (that check is thrown by a person walking into the picture).
 * @param {{refCm: number, refPx: number}|null} saved
 * @param {Array<{longPx: number, mid: {x: number, y: number}}>} samples
 * @param {{mid: {x: number, y: number}, w: number}|null} place  where the sheet was set; with no place nothing can be said
 */
export function sheetStillThere(saved, samples, place) {
  if (!saved || !place || !(saved.refPx > 0) || samples.length < REFINE_MIN_SAMPLES) return false;
  const last = samples.slice(-REFINE_MIN_SAMPLES);
  return last.every(s => Math.abs(s.longPx - saved.refPx) / saved.refPx <= STILL_NEAR && Math.hypot(s.mid.x - place.mid.x, s.mid.y - place.mid.y) <= STILL_PLACE_TOL * place.w);
}
