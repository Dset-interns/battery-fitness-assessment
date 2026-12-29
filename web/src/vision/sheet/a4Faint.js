// A white sheet on a pale wall: its edge is only a few grey levels, less than one camera picture's noise lets the
// finder see (src/vision/sheet/a4Find.js). The phone stands still, so the last pictures are averaged (the noise goes,
// the
// edge stays, finer than one grey level), slow shading is taken off and the contrast is raised; the same finder
// then looks at that picture, with all its shape checks unchanged. Used only when the plain look finds nothing.
// Measured on made-up pictures (23 Dec 2026, 540 x 960, sheet 106 px, a faint wall texture, 5 pictures each):
// noise 2.5 levels, one picture needs a step of 9 levels (0 of 5 at 6), 12 pictures find 4 of 5 at 3 levels and 5
// of 5 at 4, the length within 0.1 px; no sheet seen on 10 walls without one. Not a field result. Paper on a cream
// wall is often a little DARKER than the wall and at the same time whiter, and in the finder's usual picture
// (brightness and whiteness together, a4Find.js sheetPlane) the two cancel. So the averaged pictures are looked at
// in three ways, in turn: the usual one, the colour alone (how blue against how yellow), and the brightness upside
// down (paper darker than the wall). What is found must look like paper beside its surroundings (paperLike). A
// phone held in the hand moves a few px between pictures, so they are lined up first (alignRing). Pure: pictures
// in, sheets out. Made-up colour pictures (23 Dec 2026, 540 x 960, sheet 106 px): paper on cream and white walls,
// 5 kinds, 3 pictures each: all found, size within 0.6 px; hand shake of 0, 1, 3 and 6 px a picture, 2 each: all
// found (without lining up 1 of 2 at 3 px, 0 of 2 at 6). None seen on 8 pictures with no sheet. Not a field
// result.
import { findA4, findA4In } from "./a4Find.js";
import { alignRing } from "./alignPictures.js";

/**
 * Pictures averaged, how far apart they are taken (ms), and how much the contrast is raised. From the
 * measurement above.
 */
export const FAINT_N = 12;
export const FAINT_GRAB_MS = 90;
export const FAINT_GAIN = 4;

/** While recording the pictures are kept less often (ms), to leave the phone's time to the body reading. Own design. */
export const FAINT_GRAB_RECORDING_MS = 200;

/** Shading slower than about twice this many px is taken off (a sheet's border is far sharper). Own design. */
export const FAINT_BLUR_PX = 40;

/**
 * @param {ReadonlyArray<ArrayLike<number>>} frames  brightness pictures of w*h, all the same size
 * @param {number} w @param {number} h @param {number} [gain]
 * @returns {Uint8Array} the averaged picture, level 128 where it matches its surroundings
 */
export function faintPlane(frames, w, h, gain = FAINT_GAIN) {
  const len = w * h;
  const n = frames.length;
  const sum = new Float32Array(len);
  const W1 = w + 1;
  const I = new Float64Array(W1 * (h + 1));
  const out = new Uint8Array(len);
  for (const f of frames) for (let i = 0; i < len; i++) sum[i] += f[i];
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += sum[y * w + x];
      I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row;
    }
  }
  const r = FAINT_BLUR_PX;
  for (let y = 0; y < h; y++) {
    const t = Math.max(0, y - r);
    const b = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const a = Math.max(0, x - r);
      const c = Math.min(w, x + r + 1);
      const mean = (I[b * W1 + c] - I[t * W1 + c] - I[b * W1 + a] + I[t * W1 + a]) / ((c - a) * (b - t));
      out[y * w + x] = Math.max(0, Math.min(255, Math.round(128 + (gain * (sum[y * w + x] - mean)) / n)));
    }
  }
  return out;
}

/**
 * Paper is not much darker than what is round it, and not more coloured (grey levels of brightness less
 * whiteness). Own design.
 */
export const PAPER_DARK_MIN = 0.7;
export const PAPER_TINT_MAX = 6;

/**
 * Brightness, whiteness (the smallest of the three colours) and colour (blue against yellow, 128 = neutral) of
 * a picture.
 * @param {ArrayLike<number>} rgba
 * @param {number} n
 */
export function planesOf(rgba, n) {
  const y = new Uint8Array(n);
  const m = new Uint8Array(n);
  const c = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgba[4 * i];
    const g = rgba[4 * i + 1];
    const b = rgba[4 * i + 2];
    y[i] = (r * 77 + g * 150 + b * 29) >> 8;
    m[i] = Math.min(r, g, b);
    c[i] = Math.max(0, Math.min(255, 128 + b - ((r + g) >> 1)));
  }
  return { y, m, c };
}

/** @typedef {{y: Uint8Array, m: Uint8Array, c: Uint8Array}} Planes */
/**
 * Does the inside of a found shape look like paper beside its surroundings?
 * @param {ReadonlyArray<Planes>} f @param {number} w @param {number} h @param {Array<{x: number, y: number}>} k corners
 */
export function paperLike(f, w, h, k) {
  const cx = (k[0].x + k[1].x + k[2].x + k[3].x) / 4;
  const cy = (k[0].y + k[1].y + k[2].y + k[3].y) / 4;
  const mean = (/** @type {number} */ s) => {
    // round the shape at s times its size
    let y = 0;
    let m = 0;
    let n = 0;
    for (let e = 0; e < 4; e++) {
      for (let t = 0.1; t < 1; t += 0.2) {
        const a = k[e];
        const b = k[(e + 1) % 4];
        const px = Math.round(cx + (a.x + (b.x - a.x) * t - cx) * s);
        const py = Math.round(cy + (a.y + (b.y - a.y) * t - cy) * s);
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        for (const q of f) {
          y += q.y[py * w + px];
          m += q.m[py * w + px];
        }
        n += f.length;
      }
    }
    return n ? { y: y / n, tint: (y - m) / n } : null;
  };
  const inn = mean(0.75);
  const out = mean(1.2);
  return !!inn && !!out && inn.y >= PAPER_DARK_MIN * out.y && inn.tint <= out.tint + PAPER_TINT_MAX;
}

/** Keeps the last FAINT_N pictures and searches them. Used by the worker (src/vision/sheet/a4FaintWorker.js). */
export function createFaintFinder() {
  let ring = /** @type {Planes[]} */ ([]);
  let W = 0;
  let H = 0;
  let last = /** @type {{way: string, box: {x0: number, y0: number, x1: number, y1: number}}|null} */ (null);
  return {
    /** @param {ArrayLike<number>} rgba @param {number} w @param {number} h */
    push(rgba, w, h) {
      if (w !== W || h !== H) {
        ring = [];
        W = w;
        H = h;
      }
      ring.push(planesOf(rgba, w * h));
      if (ring.length > FAINT_N) ring.shift();
    },
    reset() {
      ring = [];
      last = null;
    },
    /**
     * @param {{x0: number, y0: number, x1: number, y1: number}|null} roi
     * @returns {{found: any[], way: string}} way: which look found it
     */
    find(roi) {
      if (ring.length < FAINT_N) return { found: [], way: "" };
      const still = alignRing(ring, W, H);
      /** @type {Array<[string, (p: Planes) => Uint8Array]>} */
      const ways = [
        ["mix", p => p.y.map((v, i) => (v + p.m[i]) >> 1)],
        ["colour", p => p.c],
        ["dark", p => p.y.map(v => 255 - v)],
      ];
      const look = (/** @type {(p: Planes) => Uint8Array} */ pick, /** @type {typeof roi} */ box) => {
        const g = faintPlane(still.map(pick), W, H);
        return (box ? findA4In(g, W, H, box) : findA4(g, W, H)).filter(
          c => c.kind === "upright" && paperLike(still, W, H, c.corners),
        );
      };
      // the sheet was just seen: the same look, round the same place, is several times quicker than the whole
      // picture three ways
      const seen = last;
      last = null;
      const tries = [
        ...(seen ? ways.filter(q => q[0] === seen.way).map(q => ({ way: q[0], pick: q[1], box: seen.box })) : []),
        ...ways.map(q => ({ way: q[0], pick: q[1], box: roi })),
      ];
      for (const { way, pick, box } of tries) {
        const found = look(pick, box);
        if (!found.length) continue;
        const m = found[0].ends;
        const r = 1.5 * found[0].longPx;
        const x = (m[0].x + m[1].x) / 2;
        const y = (m[0].y + m[1].y) / 2;
        last = { way, box: { x0: x - r, y0: y - r, x1: x + r, y1: y + r } };
        return { found, way };
      }
      return { found: [], way: "" };
    },
  };
}
