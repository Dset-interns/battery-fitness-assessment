// Height: where the top of the head (the vertex) came from, and whether the head checks could be done.
//
// KHOJ Test 1 (Height): "Objective: To measure the perpendicular distance from the feet to the vertex." and "The
// ruler of the stadiometer will be lowered until it touches the vertex of the head". So the vertex is a thing to
// MEASURE. The app has two ways to find it: the top of the person mask above the head (measured), and a guess from
// body proportions (the joint-ratio regression, an estimate). The estimate is useful to show a number and to check
// the mask against, but a result built on it is never green (Step 2 brief, J-B).
//
// Rules this file follows (Step 2 brief, common rule 2): a check that cannot be done is never passed silently. The
// mask is never thrown away because it disagrees with the estimate: it is used, and a disagreement makes the
// result amber with a reason. A frame that does not carry the numbers needed to show the mask AND compare it with
// the estimate counts as estimated.
//
// Pure: numbers in, numbers out. No DOM, clock or global state. Every limit below is "invented, tune from
// validation" (docs/development/TUNABLES.md, section "Height: vertex and head checks"); the handbook gives no number
// for any of them.
import { reason, withReasons } from "../scoring/reasons.js";

/**
 * Name of the vertex source when the top of the person mask above the head was used. The page, the audit and
 * the band all use this string.
 */
export const VERTEX_SOURCE_MASK = "segmentation_mask";

/** Name of the vertex source when the head top was estimated from body proportions. */
export const VERTEX_SOURCE_ESTIMATE = "joint_ratio_regression";

/**
 * The mask top is looked for this many times the estimated eye-to-crown distance above the eyes (the estimate
 * puts it at 1 times). It replaces the old +-10 % band (1.08 and 0.88 times) that dropped a mask which was a
 * little off without saying so. A mask top that is further away than this is not looked for at all (it is a
 * hat, a hand or the background, not a head), and the head top is then an estimate. Invented, tune from
 * validation. TUNABLES.md: VERTEX_SEARCH_CROWN_MULT.
 */
export const VERTEX_SEARCH_CROWN_MULT = 2.0;

/**
 * The mask top and the body-proportion estimate may differ by at most this many cm (median over the frames)
 * before the result is amber with HEIGHT_VERTEX_DISAGREE. Invented, tune from validation. TUNABLES.md:
 * VERTEX_DISAGREE_MAX_CM.
 */
export const VERTEX_DISAGREE_MAX_CM = 3.0;

/**
 * At least this share of the frames of an attempt must have the vertex measured from the mask for the vertex to
 * count as measured. Same share as the posture check of the page (0.8). Invented, tune from validation.
 * TUNABLES.md: VERTEX_MASK_MIN_SHARE.
 */
export const VERTEX_MASK_MIN_SHARE = 0.8;

/**
 * At least this share of the frames must have the ears (for the head roll) and the eyes (for the head top) seen
 * for those checks to count as done. Invented, tune from validation. TUNABLES.md: HEAD_LANDMARK_MIN_SHARE.
 */
export const HEAD_LANDMARK_MIN_SHARE = 0.8;

/** @param {unknown} v @returns {v is number} */
const fin = v => typeof v === "number" && Number.isFinite(v);

/** @param {number[]} xs @returns {number} the median of a non-empty list */
function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * The rows of the picture in which the top of the person mask above the head is looked for.
 * @param {number} eyeY row of the eyes (or of the nose when the eyes are not seen)
 * @param {number} crownOffsetPx estimated distance from the eyes to the crown, in pixels
 * @returns {{yStart: number, yEnd: number}} yStart is the upper row (never above the picture), yEnd the eye row
 */
export function vertexSearchWindow(eyeY, crownOffsetPx) {
  return { yStart: Math.max(0, eyeY - VERTEX_SEARCH_CROWN_MULT * crownOffsetPx), yEnd: eyeY };
}

/**
 * Choose the head top of one frame. A mask top that was found is used as it is (no clamp against the estimate);
 * the estimate is used only when there is none. The estimate is always returned too, so the two can be compared
 * later.
 * @param {{eyeY: number, crownOffsetPx: number, maskTopY: number|null}} p
 * @returns {{vertexY: number, vertexSource: string, estimateY: number}}
 */
export function selectVertex({ eyeY, crownOffsetPx, maskTopY }) {
  const estimateY = Math.max(0, eyeY - crownOffsetPx);
  if (fin(maskTopY)) return { vertexY: Math.max(0, maskTopY), vertexSource: VERTEX_SOURCE_MASK, estimateY };
  return { vertexY: estimateY, vertexSource: VERTEX_SOURCE_ESTIMATE, estimateY };
}

/**
 * Was the head top of an attempt measured or estimated, and do the mask and the estimate agree? A frame counts
 * as measured only if it says "mask" AND carries the mask row, the estimate row and the cm per pixel.
 * @param {ReadonlyArray<{vertexSource?: string, vertexY?: number, vertexEstimateY?: number, cmPerPx?: number}>}
 *   frames
 * @returns {{source: string, estimated: boolean, maskShare: number, disagreeCm: number|null, disagrees:
 *   boolean}} source: "segmentation_mask" when measured, "joint_ratio_regression" when not; disagreeCm: median
 *   gap (cm) over the measured frames, null when there are none
 */
export function vertexVerdict(frames) {
  const gaps = /** @type {number[]} */ ([]);
  for (const f of frames) {
    if (f && f.vertexSource === VERTEX_SOURCE_MASK && fin(f.vertexY) && fin(f.vertexEstimateY) && fin(f.cmPerPx))
      gaps.push(Math.abs(f.vertexY - f.vertexEstimateY) * f.cmPerPx);
  }
  const maskShare = frames.length ? gaps.length / frames.length : 0;
  const estimated = frames.length === 0 || maskShare < VERTEX_MASK_MIN_SHARE;
  const disagreeCm = gaps.length ? median(gaps) : null;
  return {
    source: estimated ? VERTEX_SOURCE_ESTIMATE : VERTEX_SOURCE_MASK,
    estimated,
    maskShare,
    disagreeCm,
    disagrees: !estimated && disagreeCm !== null && disagreeCm > VERTEX_DISAGREE_MAX_CM,
  };
}

/**
 * The head checks of an attempt. The roll of a frame is null when the ears were not seen; eyesSeen is true only
 * when the eyes were seen. A frame that does not carry the flag is not counted as seen (fail closed).
 * @param {ReadonlyArray<{headRoll?: number|null, eyesSeen?: boolean}>} frames
 * @returns {{roll: number|null, rollKnown: boolean, eyesSeen: boolean}} roll: median over the frames that have
 *   one, null when none has
 */
export function headVerdict(frames) {
  const rolls = frames.map(f => f && f.headRoll).filter(fin);
  const eyes = frames.filter(f => f && f.eyesSeen === true).length;
  return {
    roll: rolls.length ? median(rolls) : null,
    rollKnown: frames.length > 0 && rolls.length >= HEAD_LANDMARK_MIN_SHARE * frames.length,
    eyesSeen: frames.length > 0 && eyes >= HEAD_LANDMARK_MIN_SHARE * frames.length,
  };
}

/**
 * The row of the picture where the top of the person mask begins, looked for in a column band and a window of
 * rows: the first mask row (from the top of the window down) with enough mask pixels inside the band. Null when
 * there is no mask or no such row. Moved here from the page so that it can be tested on a synthetic mask. A
 * window that starts below the real top returns its own first row (the mask runs on above it); the gap to the
 * estimate then shows as a disagreement.
 * @param {{w: number, h: number, data: ArrayLike<number>, thr: number}|null|undefined} mask the mask picture; a
 *   pixel is the person when it is over `thr`
 * @param {number} W width of the analysis picture the rows and columns below are in
 * @param {number} H height of that picture
 * @param {number} cx centre column of the band, in picture pixels
 * @param {number} halfBand half width of the band, in picture pixels
 * @param {number} yStart first (upper) row of the window, in picture pixels
 * @param {number} yEnd last (lower) row of the window, in picture pixels
 * @returns {number|null} the row in picture pixels
 */
export function maskTopInBand(mask, W, H, cx, halfBand, yStart, yEnd) {
  if (!mask) return null;
  const sx = mask.w / W;
  const sy = mask.h / H;
  const c0 = Math.max(0, Math.floor((cx - halfBand) * sx));
  const c1 = Math.min(mask.w - 1, Math.ceil((cx + halfBand) * sx));
  const r0 = Math.max(0, Math.floor(yStart * sy));
  const r1 = Math.min(mask.h - 1, Math.ceil(yEnd * sy));
  const minHits = Math.max(2, Math.round((c1 - c0 + 1) * 0.04));
  for (let r = r0; r <= r1; r++) {
    const off = r * mask.w;
    let hits = 0;
    for (let c = c0; c <= c1; c++) {
      if (mask.data[off + c] > mask.thr && ++hits >= minHits) break;
    }
    if (hits >= minHits) return r / sy;
  }
  return null;
}

/**
 * How a STORED height result is shown (render time only; the stored record is never changed). A result stored
 * as GREEN before the head top had to be measured is shown as AMBER with HEIGHT_VERTEX_ESTIMATED when its audit
 * line does not say the head top came from the mask (an estimate, a name that is not known, or no audit line at
 * all: fail closed). Anything else is returned as it is.
 * @template {{valid?: boolean, confidence?: string, reasons?: Array<{code: string, params?: Record<string,
 *   unknown>}>, audit?: Array<{code: string, params?: Record<string, unknown>}>}} R
 * @param {R} r a stored height result
 * @returns {R}
 */
export function storedHeightView(r) {
  if (!r || !r.valid || r.confidence !== "GREEN") return r;
  const line = (r.audit || []).find(a => a && a.code === "AUDIT_HEIGHT");
  if (line && line.params && line.params.vertex === VERTEX_SOURCE_MASK) return r;
  return /** @type {R} */ (withReasons({ ...r, confidence: "AMBER" }, reason("HEIGHT_VERTEX_ESTIMATED")));
}
