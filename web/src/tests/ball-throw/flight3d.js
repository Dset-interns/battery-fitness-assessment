// The backward ball throw, read from the recording with no tape, no marker and nothing to tap (user, 28 Dec 2026).
// A ball in the air follows a law: it falls at 9.81 m/s² and the air slows it a little. So its path in the picture
// says where it flew, in cm, in all three directions: also when the phone does not face the lane squarely or the
// ball lands beside it.
// findFlight among all moving spots of the right size, those that follow the law together: everything else
// (people, leaves, birds) does not
// fitFlight the path by weighted least squares. What is known beforehand goes in with how well it is known: the
// athlete's distance (from the measured height), the way the phone's sensor is read out,
// a small error of the tilt. The spread of the answer comes out with it
// touchDown the landing: where the falling path meets the path after the touch; without that, where it meets the
// floor
// releaseOf when the ball left the hands: from then on hands and path go apart World: x right, d down from the
// phone, z ahead, cm; t in seconds. A direction is {a: x / z, b: d / z}, from ray()
// (src/tests/sit-reach/handAndHeels.js),
// which takes tilt and lens out. Pure: no DOM, no clock.
import { G, fitFlight, placeAt, seenAt } from "./flightFit.js";

/**
 * How well things are known beforehand (one standard deviation). DEPTH_SHARE: the athlete's distance from the
 * height, about 1.5 px in 130 with the edge of the outline; SIDE_CM_S: the ball's speed towards or away from
 * the phone; READOUT_S: the sensor reads its rows one after the other, top row to bottom row, either way round;
 * LEAN_CM_S2: a tilt error of 0.6 degrees; SPOT_PX: the middle of the ball. Own design.
 */
export const DEPTH_SHARE = 0.015;
export const SIDE_CM_S = 60;
export const READOUT_S = 0.015;
export const LEAN_CM_S2 = 10;
export const SPOT_PX = 0.7;

/**
 * The ball: its size in cm (diameter) is looked for in this range. 1 kg and 2 kg medicine balls are about 15 to
 * 25 cm. Own design.
 */
export const BALL_CM = Object.freeze([11, 32]);

/**
 * A throw: speed along the picture (cm/s), so many pictures in the air at least, and the longest hole (ms). Own
 * design.
 */
export const SPEED = Object.freeze([120, 1600]);
export const AIR_MIN = 8;
export const HOLE_MS = 140;

/**
 * @typedef {{t: number, a: number, b: number, row: number, size?: number}} Spot t: s; a, b: its direction; row:
 *   how far down the picture, -0.5 (top) to 0.5; size: its width as a direction
 */
/**
 * @typedef {{x0: number, vx: number, d0: number, vd: number, z0: number, vz: number, read: number, lean:
 *   number, t0: number, k: number}} Path read: s from top to bottom row; lean: cm/s² sideways; k: drag, 1/cm
 */

/**
 * The ball among the moving spots of each picture.
 * @param {Array<{t: number, spots: Spot[]}>} frames  in time order @param {{depth: number, fPx: number, k: number}} o
 * @returns {Spot[]|null}  its spots in the air, in time order (the last may already lie after the touch)
 */
export function findFlight(frames, { depth, fPx, k }) {
  const F = frames.filter(f => f.spots.length);
  const near = (/** @type {number} */ z) => (0.45 * 20) / z;
  let best = /** @type {Spot[]} */ ([]);
  let seed = 7;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const along = (
    /** @type {(t: number, row: number) => {a: number, b: number}} */ at,
    /** @type {number} */ tol,
    /** @type {number} */ from,
  ) => {
    // the spots on the path, forward and backward from one of them, as far as there is no hole
    const got = /** @type {Spot[]} */ ([]);
    for (const way of [1, -1]) {
      let lastT = F[from].t;
      for (let i = way > 0 ? from : from - 1; i >= 0 && i < F.length; i += way) {
        if (Math.abs(F[i].t - lastT) > HOLE_MS / 1000) break;
        let hit = null;
        let d0 = tol;
        for (const p of F[i].spots) {
          const q = at(p.t, p.row);
          const d = Math.hypot(q.a - p.a, q.b - p.b);
          if (d < d0) {
            d0 = d;
            hit = p;
          }
        }
        if (hit) {
          got.push(hit);
          lastT = F[i].t;
        }
      }
    }
    return got.sort((p, q) => p.t - q.t);
  };
  for (let n = 0; n < 6000 && F.length >= AIR_MIN; n++) {
    const i = Math.floor(next() * F.length);
    const j = Math.floor(next() * F.length);
    const T = F[j].t - F[i].t;
    if (T < 0.12 || T > 0.7) continue;
    const p = F[i].spots[Math.floor(next() * F[i].spots.length)];
    const q = F[j].spots[Math.floor(next() * F[j].spots.length)];
    const z = depth * (0.88 + 0.04 * Math.floor(next() * 7));
    const vx = ((q.a - p.a) * z) / T;
    if (Math.abs(vx) < SPEED[0] || Math.abs(vx) > SPEED[1]) continue;
    const vd = ((q.b - p.b) * z) / T - (G * T) / 2;
    const got = along(
      t => {
        const s = t - p.t;
        return { a: p.a + (vx * s) / z, b: p.b + (vd * s + (G * s * s) / 2) / z };
      },
      near(z),
      i,
    );
    if (got.length > best.length) best = got;
  }
  for (let r = 0; r < 4 && best.length >= 5; r++) {
    // now with the full law, from the middle of what was found
    const core = best.length > AIR_MIN ? best.slice(0, -1) : best;
    const fit = fitFlight(core, { depth, depthSd: 0.1 * depth, fPx, k });
    if (!fit) return null;
    const mid = core[core.length >> 1].t;
    const from = F.findIndex(f => f.t === mid);
    const more = along((t, row) => seenAt(fit.path, t, row), near(depth) * 0.6, from);
    if (more.length < 5) return null;
    best = more;
  }
  return best.length >= AIR_MIN ? best : null;
}

/**
 * So many pictures after the touch are looked at, and the touch lies at most this far (s) outside the hole
 * between the last picture in the air and the first after it. Own design.
 */
export const AFTER = 5;
export const TOUCH_SLACK_S = 0.02;

/**
 * The first touch of the ground.
 * @param {Path} p @param {Spot} last the last spot in the air @param {Spot[]} after the ball's spots after the
 *   touch @param {number} floorD how far under the phone the middle of a ball on the floor lies (cm)
 * @returns {{t: number, by: "bounce"|"floor", x: number, d: number, z: number, floorOffCm: number}|null}
 *   floorOffCm: how far the ground there lies under (+) or over the athlete's floor
 */
export function touchDown(p, last, after, floorD) {
  const at = (/** @type {number} */ t, /** @type {"bounce"|"floor"} */ by) => {
    const q = placeAt(p, t);
    return { t, by, ...q, floorOffCm: q.d - floorD };
  };
  const post = after.slice(0, AFTER);
  if (post.length >= 2) {
    const t1 = post[0].t;
    const z = placeAt(p, t1).z;
    const pts = post.map(q => ({ s: q.t + p.read * q.row - t1, d: q.b * z }));
    const line = (/** @type {number} */ g) => {
      const n = pts.length;
      const y = pts.map(q => q.d - (g * q.s * q.s) / 2);
      const a = pts.reduce((m, q) => m + q.s, 0);
      const b = pts.reduce((m, q) => m + q.s * q.s, 0);
      const c = y.reduce((m, v) => m + v, 0);
      const e = y.reduce((m, v, i) => m + v * pts[i].s, 0);
      const m = (n * e - a * c) / (n * b - a * a || 1e-9);
      const d0 = (c - m * a) / n;
      return { m, d0, g, err: y.reduce((q, v, i) => q + (v - d0 - m * pts[i].s) ** 2, 0) };
    };
    const fly = line(G);
    const roll = line(0);
    const w = fly.err <= roll.err ? fly : roll;
    const gap = (/** @type {number} */ t) => placeAt(p, t).d - (w.d0 + w.m * (t - t1) + (w.g * (t - t1) ** 2) / 2);
    let lo = last.t - TOUCH_SLACK_S;
    let hi = t1 + TOUCH_SLACK_S;
    if (gap(lo) < 0 && gap(hi) > 0) {
      for (let i = 0; i < 40; i++) {
        const m = (lo + hi) / 2;
        if (gap(m) < 0) lo = m;
        else hi = m;
      }
      return at((lo + hi) / 2, "bounce");
    }
  }
  let lo = last.t - 0.1;
  let hi = last.t + 0.25;
  if (!(placeAt(p, lo).d < floorD && placeAt(p, hi).d > floorD)) return null;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (placeAt(p, m).d < floorD) lo = m;
    else hi = m;
  }
  return at((lo + hi) / 2, "floor");
}

/**
 * While the ball is held, the wrists are at most so far (cm) from the middle of the ball: its radius and a
 * palm. The hands are looked at from this long (s) before the first spot in the air: the ball is seen on its
 * own at once, so an earlier release is a misread wrist. Own design.
 */
export const HELD_CM = 26;
export const BACK_S = 0.1;
export const HELD_SPREAD_CM = 8;

/**
 * When the ball left the hands.
 * @param {Path} p @param {Array<{t: number, at: Array<{a: number, b: number}>}>} hands both wrists, in time
 *   order; the one nearer to the path counts, because the far one is often hidden or misread @param {number}
 *   depth the athlete's distance, cm @param {number} first the first spot in the air, s
 * @returns {{t: number, heldCm: number, x: number, d: number, z: number}|null} heldCm: how near the hands were
 */
export function releaseOf(p, hands, depth, first) {
  const far = hands
    .filter(h => h.t > first - BACK_S && h.t < first + 0.25)
    .map(h => {
      const q = placeAt(p, h.t);
      return { t: h.t, cm: Math.min(...h.at.map(w => Math.hypot(w.a * depth - q.x, w.b * depth - q.d))) };
    });
  if (far.length < 3) return null;
  const least = Math.min(...far.map(q => q.cm));
  const on = (/** @type {{cm: number}} */ q) => q.cm <= least + HELD_SPREAD_CM;
  let n = 0;
  far.forEach((q, i) => {
    if (on(q)) n = i;
  });
  // the hands were never on the path, or never left it; n: the last time they were
  if (least > HELD_CM || n > far.length - 2) return null;
  const go = far.slice(n + 1, n + 4);
  const near = far
    .filter(on)
    .map(q => q.cm)
    .sort((a, b) => a - b);
  const held = near[near.length >> 1];
  let t = far[n].t;
  if (go.length >= 2) {
    const v = (go[go.length - 1].cm - go[0].cm) / (go[go.length - 1].t - go[0].t);
    if (v > 0) t = Math.min(go[0].t, Math.max(far[n].t - 0.034, go[0].t - (go[0].cm - held) / v));
  } // back along the line on which they go apart
  return { t, heldCm: held, ...placeAt(p, t) };
}
