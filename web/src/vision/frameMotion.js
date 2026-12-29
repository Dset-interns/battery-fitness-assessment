// Looking at what moves in the picture: the pure image functions behind the motion-timing tests (30 m, shuttle,
// 800 m, ball) and the hand-held alignment of the jump tests. Moved unchanged from web/index.html; only
// sprGray touches the DOM (it reads a video frame into a small gray picture), the rest are pure functions of gray
// pictures { g (Uint8Array), w, h }.
import { median } from "../shared/numeric.js";
/** @typedef {import("../shared/types.js").GrayFrame} GrayFrame */

/** Width of the gray analysis picture in pixels (the height follows the video's aspect ratio). */
export const SPR_W = 256;

/**
 * The reusable canvas of sprGray, with its 2D context kept beside it.
 * @type {(HTMLCanvasElement & {_c?: CanvasRenderingContext2D}) | null}
 */
let _sprCv = null;

/**
 * A video frame as a small gray picture. Browser only.
 * @param {HTMLVideoElement} video
 * @param {number} [wd] width in pixels (default SPR_W)
 * @returns {{g: Uint8Array, w: number, h: number}}
 */
export function sprGray(video, wd) {
  const W = video.videoWidth || video.width;
  const H = video.videoHeight || video.height;
  const w = wd || SPR_W;
  const h = Math.max(8, Math.round((w * H) / W));
  if (!_sprCv || _sprCv.width !== w || _sprCv.height !== h) {
    _sprCv = document.createElement("canvas");
    _sprCv.width = w;
    _sprCv.height = h;
    _sprCv._c = /** @type {CanvasRenderingContext2D} */ (_sprCv.getContext("2d", { willReadFrequently: true }));
  }
  const c2d = /** @type {CanvasRenderingContext2D} */ (_sprCv._c);
  c2d.drawImage(video, 0, 0, w, h);
  const d = c2d.getImageData(0, 0, w, h).data;
  const g = new Uint8Array(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  return { g, w, h };
}

// ---- Camera motion
// ---------------------------------------------------------------------------------------------- These tests look
// for what moves in the picture. A phone held in the hand makes the whole picture move. The shift of each frame
// against a reference frame is found from row and column brightness profiles (eight bands per axis, and the median
// of the bands, so a runner covering one or two bands does not fool it). The frame is aligned before it is
// compared, and positions are reported in the reference frame's coordinates, so the lines the coach tapped stay on
// the ground where they were tapped.
/**
 * The row and column brightness profiles of a gray frame (cached on the frame).
 * @param {GrayFrame} f
 * @returns {{hz: Float32Array[], vt: Float32Array[]}}
 */
export function sprBands(f) {
  if (f._bands) return f._bands;
  const { g, w, h } = f;
  const B = 8;
  const hz = [];
  const vt = [];
  const hc = new Array(B).fill(0);
  const vc = new Array(B).fill(0);
  for (let k = 0; k < B; k++) {
    hz.push(new Float32Array(w));
    vt.push(new Float32Array(h));
  }
  for (let y = 0; y < h; y++) hc[Math.min(B - 1, ((y * B) / h) | 0)]++;
  for (let x = 0; x < w; x++) vc[Math.min(B - 1, ((x * B) / w) | 0)]++;
  for (let y = 0; y < h; y++) {
    const hb = hz[Math.min(B - 1, ((y * B) / h) | 0)];
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const v = g[row + x];
      hb[x] += v;
      vt[Math.min(B - 1, ((x * B) / w) | 0)][y] += v;
    }
  }
  /** @param {Float32Array} arr @param {number} cnt */
  const norm = (arr, cnt) => {
    let m = 0;
    for (let i = 0; i < arr.length; i++) {
      arr[i] /= cnt || 1;
      m += arr[i];
    }
    m /= arr.length;
    for (let i = 0; i < arr.length; i++) arr[i] -= m;
  }; // zero mean: a change of exposure does not move the match
  hz.forEach((a, k) => norm(a, hc[k]));
  vt.forEach((a, k) => norm(a, vc[k]));
  return (f._bands = { hz, vt });
}

// Shift of `cur` against `ref` in analysis pixels (to a fraction of a pixel), such that cur(x) is about ref(x -
// shift). Zero when the scene has too little texture.
/**
 * @param {GrayFrame} ref
 * @param {GrayFrame} cur
 * @param {number} [S]  largest shift searched, in analysis pixels (default 9% of the width)
 * @returns {{x: number, y: number, okx: boolean, oky: boolean}}
 */
export function sprShift(ref, cur, S) {
  S = S || Math.round(cur.w * 0.09);
  const A = sprBands(ref);
  const B = sprBands(cur);
  /** @param {Float32Array[]} pa @param {Float32Array[]} pb */
  const axis = (pa, pb) => {
    const votes = [];
    for (let k = 0; k < pa.length; k++) {
      const a = pa[k];
      const b = pb[k];
      const n = a.length;
      const Sk = Math.min(S, (n >> 1) - 1);
      let best = 0;
      let bc = Infinity;
      let c0 = 0;
      const cs = new Float32Array(2 * Sk + 1);
      for (let s = -Sk; s <= Sk; s++) {
        const lo = s > 0 ? s : 0;
        const hi = s < 0 ? n + s : n;
        let c = 0;
        for (let x = lo; x < hi; x++) c += Math.abs(b[x] - a[x - s]);
        c = c / (hi - lo) + 0.004 * Math.abs(s);
        cs[s + Sk] = c;
        if (s === 0) c0 = c;
        if (c < bc) {
          bc = c;
          best = s;
        }
      }
      if (c0 - bc > 0.25) {
        let sub = 0; // a fraction of a pixel, from the parabola through the neighbours of the best shift
        if (best > -Sk && best < Sk) {
          const l = cs[best + Sk - 1];
          const r = cs[best + Sk + 1];
          const den = l - 2 * bc + r;
          if (den > 1e-6) sub = Math.max(-0.5, Math.min(0.5, (0.5 * (l - r)) / den));
        }
        votes.push(best + sub);
      }
    }
    return votes.length >= 3 ? { v: median(votes), ok: true } : { v: 0, ok: false };
  };
  const ax = axis(A.hz, B.hz);
  const ay = axis(A.vt, B.vt);
  return { x: ax.v, y: ay.v, okx: ax.ok, oky: ay.ok };
}

// Brightness of a gray frame at a fractional position (bilinear); NaN outside the picture.
/** @param {Uint8Array} g @param {number} w @param {number} h @param {number} x @param {number} y @returns {number} */
export function sprAt(g, w, h, x, y) {
  if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return NaN;
  const ix = x | 0;
  const iy = y | 0;
  const fx = x - ix;
  const fy = y - iy;
  const i = iy * w + ix;
  const jx = ix + 1 < w ? 1 : 0;
  const jy = iy + 1 < h ? w : 0;
  return (g[i] * (1 - fx) + g[i + jx] * fx) * (1 - fy) + (g[i + jy] * (1 - fx) + g[i + jy + jx] * fx) * fy;
}

// prev, cur: gray frames. ref (optional): the reference frame; when given, cur is aligned to it first. Returns the
// share of pixels that changed (e), where (cx, in the reference frame's 0..1 coordinates) and the mean change
// (gm).
/**
 * @param {GrayFrame|null|undefined} prev
 * @param {GrayFrame} cur
 * @param {number} [thr] brightness change that counts as moved
 * @param {GrayFrame|null} [ref]
 * @returns {{e: number, n: number, cx: number|null, gm: number, gx: number, gy: number}|null} null when the two
 *   frames cannot be compared
 */
export function sprMotion(prev, cur, thr = 22, ref = null) {
  if (!prev || prev.w !== cur.w || prev.h !== cur.h) return null;
  const { w, h } = cur;
  const a = prev.g;
  const b = cur.g;
  if (!cur.G) cur.G = ref && ref.w === w && ref.h === h ? sprShift(ref, cur) : { x: 0, y: 0 };
  const pg = prev.G || { x: 0, y: 0 };
  const dx = cur.G.x - pg.x;
  const dy = cur.G.y - pg.y;
  const still = dx === 0 && dy === 0;
  let cnt = 0;
  let sx = 0;
  let tot = 0;
  let n = 0;
  // The previous frame is brought to the position of this one (interpolated to a fraction of a pixel) before the
  // two are compared.
  for (let y = 0; y < h; y++) {
    const rc = y * w;
    const py = y - dy;
    for (let x = 0; x < w; x++) {
      const v = still ? a[rc + x] : sprAt(a, w, h, x - dx, py);
      if (v !== v) continue;
      const u = b[rc + x];
      const d = u > v ? u - v : v - u;
      tot += d;
      n++;
      if (d > thr) {
        cnt++;
        sx += x;
      }
    }
  }
  if (!n) return null;
  return {
    e: cnt / n,
    n: cnt,
    cx: cnt >= 4 ? (sx / cnt - cur.G.x) / w : null,
    gm: tot / n,
    gx: cur.G.x / w,
    gy: cur.G.y / w,
  };
}
