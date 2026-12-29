// @ts-nocheck: used by the simulator only (t6_ball.mjs)
// How the app looked for the moving ball in one picture before it read the ball's whole flight
// (src/tests/ball-throw/read.js).
// The simulated throws still feed the older reading, which stays the fallback of the scorer.
import { sprAt } from "../../../web/src/vision/frameMotion.js";

export function ballGeom(L, w) {
  const dir = Math.sign(L.refX - L.lineX) || 1,
    pxm = (Math.abs(L.refX - L.lineX) * w) / L.refM; // analysis pixels per metre
  const A = (Math.PI / 4) * (0.22 * pxm) ** 2,
    zone = L.lineX + (dir * 1.2 * pxm) / w; // thrower's zone: 1.2 m past the line
  return {
    dir,
    x0: Math.max(0, Math.min(w, Math.round(zone * w))),
    aMin: Math.max(4, 0.2 * A),
    aMax: Math.max(40, 4 * A),
    thr: 28,
  };
}

export function ballBlobs(cur, bg, geo) {
  const { g, w, h } = cur,
    xs = geo.dir > 0 ? geo.x0 : 0,
    xe = geo.dir > 0 ? w : geo.x0,
    rw = xe - xs,
    gx = cur.G ? cur.G.x : 0,
    gy = cur.G ? cur.G.y : 0;
  if (rw < 8) return { blobs: [], fg: 0 };
  const lab = new Int32Array(rw * h),
    par = [0];
  let next = 1,
    fgN = 0;
  const find = a => {
    while (par[a] !== a) {
      par[a] = par[par[a]];
      a = par[a];
    }
    return a;
  };
  for (let y = 0; y < h; y++) {
    const row = y * w + xs,
      lr = y * rw,
      sy = y + gy;
    for (let x = 0; x < rw; x++) {
      const cv = sprAt(g, w, h, xs + x + gx, sy);
      if (cv !== cv) continue;
      const d = cv - bg[row + x];
      if (d <= geo.thr && -d <= geo.thr) continue;
      fgN++;
      const left = x ? lab[lr + x - 1] : 0,
        up = y ? lab[lr - rw + x] : 0;
      let id;
      if (!left && !up) {
        id = next;
        par.push(next);
        next++;
      } else if (left && up) {
        id = left < up ? left : up;
        const a = find(left),
          b = find(up);
        if (a !== b) par[a > b ? a : b] = a < b ? a : b;
      } else id = left || up;
      lab[lr + x] = id;
    }
  }
  const fg = fgN / (rw * h);
  if (fg > 0.3) return { blobs: [], fg };
  const st = new Map();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < rw; x++) {
      const l = lab[y * rw + x];
      if (!l) continue;
      const r = find(l);
      let q = st.get(r);
      if (!q) {
        q = { a: 0, sx: 0, sy: 0, x0: x, x1: x, y0: y, y1: y };
        st.set(r, q);
      }
      q.a++;
      q.sx += x;
      q.sy += y;
      if (x < q.x0) q.x0 = x;
      if (x > q.x1) q.x1 = x;
      if (y < q.y0) q.y0 = y;
      if (y > q.y1) q.y1 = y;
    }
  const blobs = [];
  st.forEach(q => {
    const bw = q.x1 - q.x0 + 1,
      bh = q.y1 - q.y0 + 1;
    if (q.a < geo.aMin || q.a > geo.aMax) return;
    const asp = bw / bh;
    if (asp < 0.35 || asp > 2.8 || q.a / (bw * bh) < 0.35) return;
    blobs.push({
      x: (xs + q.sx / q.a) / w,
      y: q.sy / q.a / w,
      a: q.a,
      x0: (xs + q.x0) / w,
      x1: (xs + q.x1 + 1) / w,
      y0: q.y0 / w,
      y1: (q.y1 + 1) / w,
    });
  });
  blobs.sort((p, q2) => q2.a - p.a);
  return { blobs: blobs.slice(0, 6), fg };
}
