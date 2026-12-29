// The rear of a body outline in a segmentation mask. Used for the sit-ups' "heels not more than 30cms (12 inches)
// from the buttocks" (KHOJ Test 9): the pose model has no buttocks landmark, so the buttocks are read as the end
// of the outline, away from the feet, at the rows of the hip.
//
// Pure: no DOM, no clock. A mask is the page's shape: { data, w, h, thr } (a float or byte array of w x h, a pixel
// is body when data >= thr).

/**
 * The outline must be found on at least this many rows of the band: fewer is "not found" (one noisy row is not
 * an outline). Own design; tune from validation.
 */
export const MIN_OUTLINE_ROWS = 3;

/** @typedef {{data: ArrayLike<number>, w: number, h: number, thr: number}} Mask */

/**
 * The x (frame pixels) of the end of the outline that is away from the feet, at the rows around the anchor. On
 * each row it starts at the anchor's column and walks away from the feet while the pixels are body, so a second
 * person or any part of the picture that is not joined to the body at the anchor is not taken. The answer is
 * the middle of the rows' ends. It is null (never a guess) when there is no mask, the anchor is not on the
 * body, or fewer than MIN_OUTLINE_ROWS rows of the band reach it.
 * @param {Mask|null|undefined} mask
 * @param {number} W frame width in pixels
 * @param {number} H frame height in pixels
 * @param {{x: number, y: number}} anchor frame pixels (the hip)
 * @param {-1|1} away -1: the outline's end is to the left of the anchor, 1: to the right
 * @param {number} bandPx half the height of the band of rows, in frame pixels
 * @returns {number|null}
 */
export function rearOfBodyX(mask, W, H, anchor, away, bandPx) {
  if (!mask || !(mask.w > 0) || !(mask.h > 0) || !(W > 0) || !(H > 0)) return null;
  if (!Number.isFinite(anchor.x) || !Number.isFinite(anchor.y) || !Number.isFinite(bandPx) || bandPx < 0) return null;
  const sx = mask.w / W;
  const sy = mask.h / H;
  const c0 = Math.round(anchor.x * sx);
  if (c0 < 0 || c0 >= mask.w) return null;
  const r0 = Math.max(0, Math.floor((anchor.y - bandPx) * sy));
  const r1 = Math.min(mask.h - 1, Math.ceil((anchor.y + bandPx) * sy));
  /** @type {number[]} */
  const ends = [];
  for (let r = r0; r <= r1; r++) {
    const off = r * mask.w;
    if (!(mask.data[off + c0] >= mask.thr)) continue;
    let c = c0;
    while (c + away >= 0 && c + away < mask.w && mask.data[off + c + away] >= mask.thr) c += away;
    ends.push(c);
  }
  if (ends.length < MIN_OUTLINE_ROWS) return null;
  ends.sort((a, b) => a - b);
  const m = ends.length >> 1;
  const mid = ends.length % 2 ? ends[m] : (ends[m - 1] + ends[m]) / 2;
  return mid / sx;
}
