// A white sheet on a pale wall: its edge is only a few grey levels, less than one camera picture's noise lets the finder see (src/core/a4Find.js). The phone
// stands still, so the last pictures are averaged (the noise goes, the edge stays, finer than one grey level), slow shading is taken off and the contrast is
// raised; the same finder then looks at that picture, with all its shape checks unchanged. Used only when the plain look finds nothing.
// Measured on made-up pictures (23 Dec 2026, 540 x 960, sheet 106 px, a faint wall texture, 5 pictures each): noise 2.5 levels, one picture needs a step of 9
// levels (0 of 5 at 6), 12 pictures find 4 of 5 at 3 levels and 5 of 5 at 4, the length within 0.1 px; no sheet seen on 10 walls without one. Not a field result.
// Pure: pictures in, a picture out. A phone that moves only blurs the average, so nothing is found until it is still again.

/** Pictures averaged, how far apart they are taken (ms), and how much the contrast is raised. From the measurement above. */
export const FAINT_N = 12, FAINT_GRAB_MS = 90, FAINT_GAIN = 4;
/** Shading slower than about twice this many px is taken off (a sheet's border is far sharper). Own design. */
export const FAINT_BLUR_PX = 40;

/**
 * @param {ReadonlyArray<ArrayLike<number>>} frames  brightness pictures of w*h, all the same size
 * @param {number} w @param {number} h @param {number} [gain]
 * @returns {Uint8Array} the averaged picture, level 128 where it matches its surroundings
 */
export function faintPlane(frames, w, h, gain = FAINT_GAIN) {
  const len = w * h, n = frames.length, sum = new Float32Array(len), W1 = w + 1, I = new Float64Array(W1 * (h + 1)), out = new Uint8Array(len);
  for (const f of frames) for (let i = 0; i < len; i++) sum[i] += f[i];
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += sum[y * w + x]; I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row; } }
  const r = FAINT_BLUR_PX;
  for (let y = 0; y < h; y++) {
    const t = Math.max(0, y - r), b = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const a = Math.max(0, x - r), c = Math.min(w, x + r + 1), mean = (I[b * W1 + c] - I[t * W1 + c] - I[b * W1 + a] + I[t * W1 + a]) / ((c - a) * (b - t));
      out[y * w + x] = Math.max(0, Math.min(255, Math.round(128 + gain * (sum[y * w + x] - mean) / n)));
    }
  }
  return out;
}
