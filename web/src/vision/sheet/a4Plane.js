// The A4 search: the picture made small, soft and grey, and its edges.
import { OUTLINE_MIN, OUTLINE_NOISE_K } from "./a4Find.js";

/**
 * The picture to search, from camera pixels (RGBA): the mean of the brightness and the "whiteness" (the weakest
 * of red, green and blue). A white sheet is high in both; a yellow, green or red wall is low in whiteness, so
 * the sheet's edge stays strong there even where the brightness is nearly the same.
 * @param {Uint8ClampedArray|Uint8Array} rgba @param {number} n pixels @returns {Uint8Array}
 */
export function sheetPlane(rgba, n) {
  const o = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgba[4 * i];
    const g = rgba[4 * i + 1];
    const b = rgba[4 * i + 2];
    const y = (r * 77 + g * 150 + b * 29) >> 8;
    const m = r < g ? (r < b ? r : b) : g < b ? g : b;
    o[i] = (y + m) >> 1;
  }
  return o;
}

/** 3 x 3 mean, to quiet the camera's noise. */
export function blur3(/** @type {ArrayLike<number>} */ s, /** @type {number} */ w, /** @type {number} */ h) {
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let t = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          t += s[yy * w + xx];
          n++;
        }
      }
      o[y * w + x] = t / n;
    }
  }
  return o;
}

/** The mean around each pixel (a square a tenth of the picture wide). */
export function localMean(/** @type {Float32Array} */ g, /** @type {number} */ w, /** @type {number} */ h) {
  const W1 = w + 1;
  const I = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += g[y * w + x];
      I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row;
    }
  }
  const r = Math.max(6, Math.round(w / 10));
  const mean = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      mean[y * w + x] =
        (I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0));
    }
  }
  return mean;
}

/**
 * The change across each pixel (Sobel, in grey levels over 2 px), its direction, and the outline threshold.
 * @returns {{gx: Float32Array, gy: Float32Array, mag: Float32Array, T: number, Tq: number}}
 */
export function gradient(/** @type {Float32Array} */ g, /** @type {number} */ w, /** @type {number} */ h) {
  const n = w * h;
  const gxA = new Float32Array(n);
  const gyA = new Float32Array(n);
  const mag = new Float32Array(n);
  const hist = new Uint32Array(256);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = (g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1] - (g[i - w - 1] + 2 * g[i - 1] + g[i + w - 1])) / 4;
      const gy = (g[i + w - 1] + 2 * g[i + w] + g[i + w + 1] - (g[i - w - 1] + 2 * g[i - w] + g[i - w + 1])) / 4;
      const m = Math.hypot(gx, gy);
      gxA[i] = gx;
      gyA[i] = gy;
      mag[i] = m;
      hist[Math.min(255, m | 0)]++;
    }
  }
  let acc = 0;
  let med = 0;
  let q1 = -1;
  const half = ((w - 2) * (h - 2)) / 2;
  for (let k = 0; k < 256; k++) {
    acc += hist[k];
    if (q1 < 0 && acc >= half / 2) q1 = k + 0.5;
    if (acc >= half) {
      med = k + 0.5;
      break;
    }
  }
  // T: the outline threshold (from the typical change); Tq: from the calm quarter of the picture, which a busy
  // cloth does not raise (the edge search)
  return {
    gx: gxA,
    gy: gyA,
    mag,
    T: Math.max(OUTLINE_MIN, OUTLINE_NOISE_K * med),
    Tq: Math.max(OUTLINE_MIN * 0.75, OUTLINE_NOISE_K * Math.max(0, q1)),
  };
}
