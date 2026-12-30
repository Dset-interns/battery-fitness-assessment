// The ball's path read from its spots in the picture (src/tests/ball-throw/flight3d.js). Made-up throws with a known
// distance, seen by a made-up camera; no footage.
import { describe, it, expect } from "vitest";
import { findFlight, touchDown, releaseOf, DEPTH_SHARE } from "@src/tests/ball-throw/flight3d.js";
import { dragOf, fitFlight, placeAt, spreadOf, G } from "@src/tests/ball-throw/flightFit.js";
import { kept } from "../../helpers/kept.js";

const F = 872,
  H = 720;
/** The camera's height and the ball's radius, cm. */
const CAM_H = 100,
  BALL_R = 10;
/** When the ball of this path touches the floor. @param {any} p */
const landTime = p => {
  let lo = 1.2,
    hi = 5;
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2;
    if (placeAt(p, m).d < CAM_H - BALL_R) lo = m;
    else hi = m;
  }
  return lo;
};
/**
 * The path that lands `dist` cm away and `side` cm to the side.
 * @typedef {{dist: number, z: number, side: number, x0: number, up: number, d0: number, k: number}} Throw
 */
const flightOf = kept((/** @type {Throw} */ { dist, z, side, x0, up, d0, k }) => {
  const p = { x0, vx: 0, d0, vd: -up, z0: z, vz: 0, read: 0, lean: 0, t0: 1, k };
  let lo = 100,
    hi = 2000;
  for (let i = 0; i < 40; i++) {
    p.vx = (lo + hi) / 2;
    p.vz = side / (landTime(p) - 1);
    if (placeAt(p, landTime(p)).x - x0 < dist) lo = p.vx;
    else hi = p.vx;
  }
  return p;
});
/**
 * One throw.
 * @param {{dist?: number, z?: number, side?: number, x0?: number, kg?: number, noise?: number, read?: number,
 *   bounce?: number, seed?: number, fps?: number, up?: number, others?: boolean, lean?: number}} o
 */
function thrown(o = {}) {
  const {
    dist = 700,
    z = 1000,
    side = 0,
    x0 = -400,
    kg = 2,
    noise = 0.4,
    read = 0.012,
    bounce = 0.3,
    fps = 30,
    up = 480,
    others = true,
    lean = 0,
  } = o;
  let seed = o.seed ?? 3;
  const u = () => (seed = (seed * 48271) % 2147483647) / 2147483647,
    n = () => Math.sqrt(-2 * Math.log(u() + 1e-9)) * Math.cos(6.283 * u());
  const tip = (lean * Math.PI) / 180,
    turned = (/** @type {{a: number, b: number}} */ q) => ({
      a: q.a * Math.cos(tip) - q.b * Math.sin(tip),
      b: q.a * Math.sin(tip) + q.b * Math.cos(tip),
    }),
    camH = CAM_H,
    r = BALL_R,
    k = dragOf(kg, 2 * r),
    d0 = camH - 200; // released 2 m over the floor
  const p = flightOf({ dist, z, side, x0, up, d0, k });
  const tl = landTime(p),
    L = placeAt(p, tl);
  const ball = (/** @type {number} */ t) => {
    if (t <= tl) return placeAt(p, t);
    const s = t - tl,
      v = bounce * 600,
      q = v ? Math.min(0, -v * s + (G * s * s) / 2) : 0;
    return { x: L.x + 0.5 * p.vx * s, d: L.d + q, z: L.z };
  };
  const frames = [],
    hands = [];
  for (let i = 0; i < 2.8 * fps; i++) {
    const t = 0.7 + i / fps + 0.004,
      spots = [];
    let row = 0,
      q = ball(t);
    for (let j = 0; j < 3; j++) {
      q = ball(t + read * row);
      row = ((q.d / q.z) * F) / H;
    }
    if (t > 1.04)
      spots.push({
        t,
        ...turned({ a: ((q.x / q.z) * F + noise * n()) / F, b: ((q.d / q.z) * F + noise * n()) / F }),
        row,
      });
    if (others) for (let j = 0; j < 4; j++) spots.push({ t, a: -0.6 + 1.2 * u(), b: -0.3 + 0.4 * u(), row: 0 });
    frames.push({ t, spots });
    const h = t <= 1 ? placeAt(p, t) : { x: x0 + p.vx * 0.3 * (t - 1), d: d0 - 60 * (t - 1), z };
    hands.push({
      t,
      at: [{ a: 0, b: 0.1 }, turned({ a: (h.x + 8) / z + (0.7 * n()) / F, b: (h.d + 6) / z + (0.7 * n()) / F })],
    });
  }
  return { frames, hands, k, camH, r, truth: Math.hypot(dist, side), z, L, x0, d0 };
}
/**
 * The whole way, as the reader goes it. The heels stand under the release, seen with the same depth.
 * @param {ReturnType<typeof thrown>} w
 * @param {number} off  the athlete's distance read wrongly by this share
 */
function read(w, off = 0) {
  const depth = w.z * (1 + off),
    o = { depth, fPx: F, k: w.k },
    air = findFlight(w.frames, o);
  if (!air) return null;
  const f0 = fitFlight(air.slice(0, -1), { ...o, depthSd: DEPTH_SHARE * depth });
  if (!f0) return null;
  const last = air[air.length - 2],
    after = w.frames.filter(f => f.t > last.t + 0.001).map(f => f.spots[0]);
  const land = touchDown(f0.path, last, after.slice(1), w.camH - w.r),
    rel = releaseOf(f0.path, w.hands, depth, air[0].t),
    heel = (w.x0 / w.z) * depth;
  if (!land) return null;
  return {
    cm: Math.hypot(land.x - heel, land.z - depth),
    rel: rel && rel.x - w.x0,
    land,
    sd: spreadOf(p => placeAt(p, land.t).x, f0.path, f0.cov),
  };
}
/** Many throws; how far off. @param {object} more @param {number} [off] */
function many(more, off = 0) {
  const d = [],
    rel = [];
  let seed = 1,
    lost = 0;
  for (const [dist, z] of [
    [300, 700],
    [500, 800],
    [700, 1000],
    [900, 1100],
    [1100, 1300],
  ])
    for (const [side, kg, bounce, rd] of [
      [-60, 1, 0, 0.02],
      [0, 2, 0.3, -0.02],
      [60, 1, 0.3, -0.01],
      [60, 2, 0, 0.01],
      [-60, 2, 0.3, -0.01],
      [0, 1, 0, 0.02],
    ]) {
      const w = thrown({ dist, z, side, kg, bounce, read: rd, x0: -dist / 2 - 50, seed: ++seed, ...more }),
        r = read(w, off);
      if (!r) {
        lost++;
        continue;
      }
      d.push(Math.abs(r.cm - w.truth));
      if (r.rel !== null) rel.push(Math.abs(r.rel));
      else lost++;
    }
  d.sort((a, b) => a - b);
  rel.sort((a, b) => a - b);
  return {
    n: d.length,
    lost,
    mid: d[d.length >> 1],
    worst: d[d.length - 1],
    relMid: rel[rel.length >> 1],
    relWorst: rel[rel.length - 1],
  };
}

describe("the throw from the ball's own path", () => {
  for (const [name, more, off, mid, worst] of /** @type {Array<[string, object, number, number, number]>} */ ([
    ["all known well", {}, 0, 5, 20],
    ["the phone's lean read 0.5 degrees wrong", { lean: 0.5 }, 0, 9, 30],
    ["the athlete's size read 1.5 % wrong", {}, 0.015, 12, 30],
    ["spots 1 px unsure", { noise: 1 }, 0, 9, 35],
  ]))
    it(`throws of 3 to 11 m, straight and to the side, both balls, bouncing or stopping dead, among other moving spots: ${name}`, () => {
      const m = many(more, off);
      expect(m.lost).toBe(0);
      expect(m.mid).toBeLessThan(mid);
      expect(m.worst).toBeLessThan(worst);
    }, 60000);
  it("no ball, no flight", () => {
    const w = thrown({});
    expect(
      findFlight(
        w.frames.map(f => ({ ...f, spots: f.spots.slice(-4) })),
        { depth: 1000, fPx: F, k: w.k },
      ),
    ).toBeNull();
  });
});
