// The vertical shake of the picture, measured on the BACKGROUND only: the two side strips of the frame, outside
// the athlete. The existing whole-picture shift (src/vision/frameMotion.js) follows whatever is brightest and
// moving; against a plain wall that is the athlete, so a jump read as "the phone moved" and correcting for it
// would subtract the jump itself. Here the athlete's columns are left out, and a frame with too little texture in
// the strips (a plain wall) says "not reliable" instead of guessing.

/** The width of each side strip, as a share of the frame width. */
export const STRIP_SHARE = 0.18;

/**
 * The strips must vary at least this much along their height (standard deviation of the row means, on 0-255) to
 * hold anything to lock onto. Provisional.
 */
export const MIN_TEXTURE = 2.5;

/** The largest shift searched (rows of the small gray picture). */
export const MAX_SHIFT_ROWS = 24;

/** A strip is not used when the athlete's body points come within this share of the frame width of it. */
export const BODY_MARGIN = 0.04;

/**
 * Row means of the two side strips, or null when the athlete is in a strip.
 * @param {{g: Uint8Array, w: number, h: number}} gray
 * @param {Array<{x: number}>|null} lm  the athlete's body points (normalised x)
 * @returns {{rows: Float32Array, texture: number}|null}
 */
export function stripProfile(gray, lm) {
  const { g, w, h } = gray;
  const sw = Math.max(2, Math.round(w * STRIP_SHARE));
  if (lm && lm.length) {
    const xs = lm.map(p => p.x);
    if (Math.min(...xs) < STRIP_SHARE + BODY_MARGIN || Math.max(...xs) > 1 - STRIP_SHARE - BODY_MARGIN) return null;
  }
  const rows = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = 0; x < sw; x++) s += g[y * w + x] + g[y * w + (w - 1 - x)];
    rows[y] = s / (2 * sw);
  }
  let m = 0;
  for (let y = 0; y < h; y++) m += rows[y];
  m /= h;
  let v = 0;
  for (let y = 0; y < h; y++) v += (rows[y] - m) ** 2;
  return { rows, texture: Math.sqrt(v / h) };
}

/**
 * How far the current profile has moved down against the reference, in rows (sub-row by a parabola through the
 * best three), or null when not reliable.
 * @param {{rows: Float32Array, texture: number}} ref @param {{rows: Float32Array, texture: number}} cur
 * @returns {number|null}
 */
export function profileShift(ref, cur) {
  if (ref.texture < MIN_TEXTURE || cur.texture < MIN_TEXTURE) return null;
  const h = ref.rows.length;
  const S = Math.min(MAX_SHIFT_ROWS, h >> 2);
  /** @type {number[]} */ const cost = [];
  for (let d = -S; d <= S; d++) {
    let sad = 0;
    let n = 0;
    for (let y = S; y < h - S; y++) {
      sad += Math.abs(cur.rows[y] - ref.rows[y - d]);
      n++;
    }
    cost.push(sad / n);
  }
  let k = 0;
  for (let i = 1; i < cost.length; i++) if (cost[i] < cost[k]) k = i;
  // The best shift must be clearly better than the typical one, or the strips only matched by chance
  const mean = cost.reduce((a, b) => a + b, 0) / cost.length;
  if (!(cost[k] < mean * 0.6)) return null;
  let d = k - S;
  if (k > 0 && k < cost.length - 1) {
    const a = cost[k - 1];
    const b = cost[k];
    const c = cost[k + 1];
    const den = a - 2 * b + c;
    if (den > 1e-9) d += (0.5 * (a - c)) / den;
  }
  return d;
}
