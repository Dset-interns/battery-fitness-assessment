// @ts-nocheck: a simulator script, run by hand (node tools/validation/virtual/run.mjs)
// Small gray pictures of a track with moving figures, as the app's analysis sees them (256 or 512 px wide), put
// through the app's own frameMotion code.
import { sprShift, sprMotion } from "../../../web/src/vision/frameMotion.js";
import { camera } from "./world.mjs";
export function scene(r, { w = 256, D, h = 120, x = 0, contrast = 90, noise = 2, yaw = 0 }) {
  const H = Math.round((w * 9) / 16),
    cam = camera({ W: w, H, h, x, yaw }),
    pad = 24,
    W2 = w + 2 * pad,
    H2 = H + 2 * pad,
    big = new Float32Array(W2 * H2),
    horizon = H / 2;
  const blobs = Array.from({ length: 60 }, () => [r.range(0, W2), r.range(0, H2), r.range(3, 14), r.range(-28, 28)]);
  for (let yy = 0; yy < H2; yy++)
    for (let xx = 0; xx < W2; xx++) {
      let v = yy - pad > horizon ? 105 : 140;
      for (const b of blobs) {
        const dx = xx - b[0],
          dy = yy - b[1];
        if (dx * dx + dy * dy < b[2] * b[2]) v += b[3];
      }
      big[yy * W2 + xx] = v;
    }
  const table = Float32Array.from({ length: 4096 }, () => r.gauss(noise));
  let np = 0;
  /**
   * figs: [{a, b, r (cm), v (gray)}] thick lines in cm; shift: the camera's own movement in px; light: added
   * brightness
   */
  function draw(figs, { sx = 0, sy = 0, light = 0 } = {}) {
    const g = new Uint8Array(w * H),
      f = new Float32Array(w * H),
      ix = Math.floor(sx),
      iy = Math.floor(sy),
      fx = sx - ix,
      fy = sy - iy;
    for (let y = 0; y < H; y++)
      for (let xx = 0; xx < w; xx++) {
        const i = (y + pad - iy) * W2 + xx + pad - ix;
        f[y * w + xx] =
          big[i] * (1 - fx) * (1 - fy) +
          big[i - 1] * fx * (1 - fy) +
          big[i - W2] * (1 - fx) * fy +
          big[i - W2 - 1] * fx * fy;
      }
    for (const c of figs) {
      const A = cam.project(c.a),
        B = cam.project(c.b),
        rad = (c.r * cam.f) / c.a.z,
        ax = A.x + sx,
        ay = A.y + sy,
        dx = B.x - A.x,
        dy = B.y - A.y,
        L = dx * dx + dy * dy || 1e-9;
      for (
        let y = Math.max(0, Math.floor(Math.min(ay, ay + dy) - rad - 1));
        y <= Math.min(H - 1, Math.ceil(Math.max(ay, ay + dy) + rad + 1));
        y++
      )
        for (
          let xx = Math.max(0, Math.floor(Math.min(ax, ax + dx) - rad - 1));
          xx <= Math.min(w - 1, Math.ceil(Math.max(ax, ax + dx) + rad + 1));
          xx++
        ) {
          const u = Math.max(0, Math.min(1, ((xx + 0.5 - ax) * dx + (y + 0.5 - ay) * dy) / L)),
            d = Math.hypot(xx + 0.5 - ax - u * dx, y + 0.5 - ay - u * dy),
            cov = Math.max(0, Math.min(1, rad - d + 0.5)) * (c.alpha ?? 1);
          if (cov > 0) {
            const i = y * w + xx;
            f[i] += (c.v - f[i]) * cov;
          }
        }
    }
    for (let i = 0; i < g.length; i++) {
      np = (np * 5 + 1 + (i & 7)) & 4095;
      g[i] = Math.max(0, Math.min(255, f[i] + light + table[(np + i) & 4095]));
    }
    np = (np + 1 + ((r.u() * 4095) | 0)) & 4095;
    return { g, w, h: H };
  }
  return { cam, w, H, draw, dark: 120 - contrast };
}
/** A runner at x (cm): body, two legs and two arms swinging with the distance covered. */
export function runner(x, z, { v = 30, stride = 0, S = 165, dir = 1, crouch = 0 } = {}) {
  const hip = 0.53 * S - crouch,
    sh = 0.82 * S - crouch * 1.3,
    a = 0.6 * Math.sin(stride),
    P = (dx, y) => ({ x: x + dir * dx, y, z });
  return [
    { a: P(0, hip), b: P(6, sh), r: 13, v },
    { a: P(8, sh + 22), b: P(8, sh + 26), r: 10, v },
    { a: P(0, hip), b: P(80 * Math.sin(a), 6), r: 6, v },
    { a: P(0, hip), b: P(-80 * Math.sin(a), 6 + 15 * Math.abs(a)), r: 6, v },
    { a: P(6, sh), b: P(6 - 45 * Math.sin(a), sh - 42), r: 4, v },
    { a: P(6, sh), b: P(6 + 45 * Math.sin(a), sh - 42), r: 4, v },
  ];
}
/**
 * Pictures to the records the app keeps. `alignAll`: measure the picture's shift on every frame (hand-held), else
 * only a steady phone.
 */
export function recorder(sc, alignAll) {
  let ref = null,
    prev = null;
  return (pic, t) => {
    if (!ref) ref = pic;
    pic.G = alignAll && pic !== ref ? sprShift(ref, pic) : { x: 0, y: 0 };
    const f = sprMotion(prev, pic, 22, ref);
    prev = pic;
    return f ? { postureOk: true, t, ...f } : null;
  };
}
