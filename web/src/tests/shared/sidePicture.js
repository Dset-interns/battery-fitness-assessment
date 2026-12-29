// The standing broad jump read from pictures, with no sheet, no tape and nothing to tap (user, 28 Dec 2026): line
// 1 is the front of the toes, line 2 the back of the rear heel, and the score is what lies between them on the
// floor.
// feet the landing spot is empty in the standing picture, and the starting spot is empty in the landing picture:
// what differs between the two is the athlete, in shoes or barefoot;
// phone it may move a little between the two pictures: the room behind the athlete says by how much
// (matchPictures);
// size the athlete's own measured height, standing, with the phone's tilt: it gives the phone's height over the
// floor, and so the place of any point ON the floor in cm. Landing nearer to
// the phone therefore changes nothing. The pose points only say where to look; the edge of the shoe is taken from
// the picture itself. Pure: no DOM, no clock. Pictures are {data: RGBA bytes, w, h}.
import { onFloor, ray } from "../../vision/ray.js";
import { FOOT_EDGE, FOOT_MID } from "./standingSize.js";
/** @typedef {import("../sit-reach/handAndHeels.js").Floor} Floor */

/** @typedef {{x: number, y: number}} Pt */
/** @typedef {{data: Uint8ClampedArray|Uint8Array, w: number, h: number}} Pic */
/** @typedef {{x0: number, x1: number, y0: number, y1: number}} Box */
/**
 * @typedef {{c: number, s: number, x: number, y: number, n: number, share: number}} Match a point p of picture
 *   a is at (c x - s y + x, s x + c y + y) in picture b; n: places that agree; share: of those looked at
 */

/**
 * Lining up two pictures, on a half-size grey copy: size of a patch, how far it may have moved (px of the half
 * picture), how many patches, how well they must agree (px). Own design.
 */
export const PATCH = 8;
export const MOVE_MOST = 24;
export const PATCHES = 140;
export const AGREE_PX = 1;
export const MATCH_MIN = 25;

/**
 * A pixel belongs to the athlete when a colour differs by this much (0 to 255) from the empty floor; a shadow
 * makes all colours darker by the same share, down to SHADOW_DARKEST. Own design; first recording, 28 Dec 2026:
 * noise and soft shadow stay under 28, light shoes and dark trousers are over 45.
 */
export const DIFFERS = 28;
export const SHADOW_DARKEST = 0.42;
export const SHADOW_EVEN = 0.08;

/**
 * The edge of a foot, as shares of the athlete's height in px: how far the edge may lie from the model's
 * points, how far down the sole may be, how much of the legs is looked at; the far foot looks out by POKE_PX or
 * more; a step up of the lower edge by STEP_UP within STEP_PX columns is another foot, and the far foot stands
 * at most FAR_UP higher in the picture; the row of an end is the lowest within TIP of it. Own design.
 */
export const EDGE_FAR = 0.1;
export const SOLE_FAR = 0.12;
export const LEG_UP = 0.22;
export const STEP_UP = 0.025;
export const STEP_PX = 3;
export const POKE_PX = 2;
export const FAR_UP = 0.16;
export const TIP = 0.02;

/**
 * NOTCH: how wide a dent in the lower edge of one shoe may be. As a share of the athlete's height. Own design:
 * about 5 cm.
 */
export const NOTCH = 0.03;

/** Holes up to twice this (px) in the outline are closed. */
export const CLOSE_PX = 2;

/** Half-size brightness. @param {Pic} p */
function halfGrey(p) {
  const w = p.w >> 1;
  const h = p.h >> 1;
  const g = new Float32Array(w * h);
  const W = p.w * 4;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = 2 * y * W + 8 * x;
      let s = 0;
      for (const k of [i, i + 4, i + W, i + W + 4]) s += p.data[k] + 2 * p.data[k + 1] + p.data[k + 2];
      g[y * w + x] = s / 16;
    }
  return { g, w, h };
}

/**
 * How the phone moved between two pictures, from the room outside the boxes `skip` (px of the full picture).
 * Null when the room shows too little.
 * @param {Pic} a
 * @param {Pic} b
 * @param {Box[]} skip
 * @returns {Match|null}
 */
export function matchPictures(a, b, skip) {
  const A = halfGrey(a);
  const B = halfGrey(b);
  const { w, h } = A;
  const R = PATCH;
  const edge = R + MOVE_MOST + 1;
  const found = /** @type {Array<{x: number, y: number, k: number}>} */ ([]);
  for (let y = edge; y < h - edge; y += R) {
    for (let x = edge; x < w - edge; x += R) {
      if (skip.some(q => 2 * x > q.x0 - 2 * R && 2 * x < q.x1 + 2 * R && 2 * y > q.y0 - 2 * R && 2 * y < q.y1 + 2 * R))
        continue;
      let xx = 0;
      let yy = 0;
      let xy = 0;
      for (let j = -R; j <= R; j += 1)
        for (let i = -R; i <= R; i += 1) {
          const m = (y + j) * w + x + i;
          const gx = A.g[m + 1] - A.g[m - 1];
          const gy = A.g[m + w] - A.g[m - w];
          xx += gx * gx;
          yy += gy * gy;
          xy += gx * gy;
        }
      // a corner, not a plain edge along which a patch could slide
      found.push({ x, y, k: (xx + yy) / 2 - Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy) });
    }
  }
  found.sort((p, q) => q.k - p.k);
  const at = /** @type {Array<{x: number, y: number, u: number, v: number}>} */ ([]);
  for (const p of found.slice(0, PATCHES)) {
    let best = Infinity;
    let bx = 0;
    let by = 0;
    const cost = (/** @type {number} */ dx, /** @type {number} */ dy) => {
      let m = 0;
      let s = 0;
      let n = 0;
      for (let j = -R; j <= R; j += 2)
        for (let i = -R; i <= R; i += 2) {
          m += B.g[(p.y + dy + j) * w + p.x + dx + i] - A.g[(p.y + j) * w + p.x + i];
          n++;
        }
      m /= n;
      for (let j = -R; j <= R; j += 2)
        for (let i = -R; i <= R; i += 2)
          s += Math.abs(B.g[(p.y + dy + j) * w + p.x + dx + i] - A.g[(p.y + j) * w + p.x + i] - m);
      return s / n;
    };
    for (let dy = -MOVE_MOST; dy <= MOVE_MOST; dy++)
      for (let dx = -MOVE_MOST; dx <= MOVE_MOST; dx++) {
        const s = cost(dx, dy);
        if (s < best) {
          best = s;
          bx = dx;
          by = dy;
        }
      }
    if (Math.abs(bx) === MOVE_MOST || Math.abs(by) === MOVE_MOST) continue;
    const sub = (/** @type {number} */ l, /** @type {number} */ r) =>
      l + r - 2 * best > 1e-6 ? (0.5 * (l - r)) / (l + r - 2 * best) : 0;
    at.push({
      x: p.x,
      y: p.y,
      u: p.x + bx + sub(cost(bx - 1, by), cost(bx + 1, by)),
      v: p.y + by + sub(cost(bx, by - 1), cost(bx, by + 1)),
    });
  }
  const fit = (/** @type {typeof at} */ q) => {
    // turn, size and shift by least squares
    const n = q.length;
    const mx = q.reduce((s, p) => s + p.x, 0) / n;
    const my = q.reduce((s, p) => s + p.y, 0) / n;
    const mu = q.reduce((s, p) => s + p.u, 0) / n;
    const mv = q.reduce((s, p) => s + p.v, 0) / n;
    let d = 0;
    let c = 0;
    let s = 0;
    for (const p of q) {
      const x = p.x - mx;
      const y = p.y - my;
      const u = p.u - mu;
      const v = p.v - mv;
      d += x * x + y * y;
      c += x * u + y * v;
      s += x * v - y * u;
    }
    if (!(d > 0)) return null;
    c /= d;
    s /= d;
    return { c, s, x: mu - c * mx + s * my, y: mv - s * mx - c * my };
  };
  const inside = (/** @type {NonNullable<ReturnType<typeof fit>>} */ m) =>
    at.filter(p => Math.hypot(m.c * p.x - m.s * p.y + m.x - p.u, m.s * p.x + m.c * p.y + m.y - p.v) <= AGREE_PX);
  let top = /** @type {typeof at} */ ([]);
  let seed = 1;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647; // the same picture always gives the same answer
  for (let i = 0; i < 400 && at.length >= MATCH_MIN; i++) {
    const p = at[Math.floor(next() * at.length)];
    const q = at[Math.floor(next() * at.length)];
    if (Math.hypot(p.x - q.x, p.y - q.y) < w / 8) continue;
    const m = fit([p, q]);
    if (!m || Math.abs(m.s) > 0.1 || Math.abs(m.c - 1) > 0.1) continue;
    const g = inside(m);
    if (g.length > top.length) top = g;
  }
  if (top.length < MATCH_MIN) return null;
  let m = /** @type {NonNullable<ReturnType<typeof fit>>} */ (fit(top));
  const again = inside(m);
  if (again.length >= MATCH_MIN) m = /** @type {typeof m} */ (fit(again));
  return { c: m.c, s: m.s, x: 2 * m.x, y: 2 * m.y, n: again.length, share: again.length / at.length };
}

/** @param {Pt} p @param {Match} m */ export const toB = (p, m) => ({
  x: m.c * p.x - m.s * p.y + m.x,
  y: m.s * p.x + m.c * p.y + m.y,
});

/** @param {Match} m @returns {Match} */ export const back = m => {
  const d = m.c * m.c + m.s * m.s;
  const c = m.c / d;
  const s = -m.s / d;
  return { ...m, c, s, x: -(c * m.x - s * m.y), y: -(s * m.x + c * m.y) };
};

/**
 * Is this pixel of picture `a` the athlete, and not the floor of the empty picture `b` nor a shadow on it?
 * @param {Pic} a
 * @param {Pic} b
 * @param {Match} m a to b
 */
export function athleteAt(a, b, m) {
  return (/** @type {number} */ x, /** @type {number} */ y) => {
    const q = toB({ x, y }, m);
    const u = Math.round(q.x);
    const v = Math.round(q.y);
    if (x < 1 || y < 1 || x >= a.w - 1 || y >= a.h - 1 || u < 1 || v < 1 || u >= b.w - 1 || v >= b.h - 1) return false;
    const rgb = (/** @type {Pic} */ p, /** @type {number} */ px, /** @type {number} */ py) => {
      const o = [0, 0, 0];
      for (const [i, j, k] of [
        [0, 0, 2],
        [1, 0, 1],
        [-1, 0, 1],
        [0, 1, 1],
        [0, -1, 1],
      ]) {
        const n = 4 * ((py + j) * p.w + px + i);
        for (let c = 0; c < 3; c++) o[c] += (k * p.data[n + c]) / 6;
      }
      return o;
    };
    const p = rgb(a, x, y);
    const e = rgb(b, u, v);
    const off = Math.max(...p.map((c, i) => Math.abs(c - e[i])));
    if (off <= DIFFERS) return false;
    const r = p.map((c, i) => (c + 4) / (e[i] + 4));
    const lo = Math.min(...r);
    const hi = Math.max(...r);
    return !(hi < 1 && lo >= SHADOW_DARKEST && hi - lo <= SHADOW_EVEN);
  };
}

/**
 * @typedef {{sole: Pt, near: {heel: Pt|null, toe: Pt|null}, heels: Pt[], toes: Pt[]}} Feet sole: under the
 *   middle of the foot nearer to the phone; near: its ends; heels, toes: of both feet as far as they are seen,
 *   none when that side of the outline has no end (a shadow); each on the row of its own sole
 */

/**
 * Both feet of somebody standing side-on, from the outline: along its lower edge the near shoe is lowest, and
 * where the edge steps up the far shoe begins. The model's points only say where to begin and which way the
 * feet point: side-on it often puts the far foot on the near one.
 * @param {(x: number, y: number) => boolean} is @param {Pt[]} points heels, then toes, of both feet @param
 *   {Pt[]} shins points on the lower legs @param {number} tall the athlete's height, px @returns {Feet|null}
 */
export function feetOf(is, points, shins, tall) {
  const [h1, h2, t1, t2] = points;
  const ahead = Math.sign(t1.x + t2.x - h1.x - h2.x) || 1;
  const xs = points.map(p => p.x);
  const low = Math.max(...points.map(p => p.y));
  if (Math.abs(t1.x + t2.x - h1.x - h2.x) / 2 < 0.03 * tall) return null; // the feet point at the phone
  const x0 = Math.floor(Math.min(...xs) - EDGE_FAR * tall);
  const y0 = Math.floor(low - LEG_UP * tall);
  const w = Math.ceil(Math.max(...xs) + EDGE_FAR * tall) - x0;
  const h = Math.ceil(low + SOLE_FAR * tall) - y0;
  const raw = new Uint8Array(w * h);
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (is(x0 + x, y0 + y)) raw[y * w + x] = 1;
  // Small holes are closed (a shoe has places as bright as the floor), specks fall away: only what hangs together
  // with the legs counts
  const some = (/** @type {Uint8Array} */ v, /** @type {number} */ want) => {
    const o = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let hit = 0;
        for (let j = -CLOSE_PX; j <= CLOSE_PX && !hit; j++)
          for (let i = -CLOSE_PX; i <= CLOSE_PX && !hit; i++) {
            const a = x + i;
            const b = y + j;
            if (a >= 0 && b >= 0 && a < w && b < h && v[b * w + a] === want) hit = 1;
          }
        o[y * w + x] = hit ? want : 1 - want;
      }
    return o;
  };
  const shut = some(some(raw, 1), 0);
  const todo = /** @type {number[]} */ ([]);
  for (const p of [...shins, ...points]) {
    const x = Math.round(p.x) - x0;
    const y = Math.round(p.y) - y0;
    if (x >= 0 && y >= 0 && x < w && y < h && shut[y * w + x] && !m[y * w + x]) {
      m[y * w + x] = 1;
      todo.push(y * w + x);
    }
  }
  while (todo.length) {
    const k = /** @type {number} */ (todo.pop());
    const x = k % w;
    for (const n of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w])
      if (n >= 0 && n < w * h && shut[n] && !m[n]) {
        m[n] = 1;
        todo.push(n);
      }
  }
  const foot = new Int32Array(w).fill(-1);
  for (let x = 0; x < w; x++)
    for (let y = h - 1; y >= 3; y--)
      if (m[y * w + x] && m[(y - 1) * w + x] && m[(y - 2) * w + x] && m[(y - 3) * w + x]) {
        foot[x] = y;
        break;
      }
  // The near shoe: outwards from the lowest place, along a lower edge that may slant but does not jump
  const sole = [...foot].filter(v => v >= 0).sort((a, b) => b - a)[4];
  if (!(sole > 0) || sole >= h - 2) return null; // the outline runs out below: a shadow or a mirror, not a sole
  const mid = foot.findIndex(v => v >= sole);
  const tip = Math.max(3, Math.round(TIP * tall));
  const at = (/** @type {number} */ x, /** @type {number} */ d, n = tip) => {
    let low = 0;
    for (let k = 0; k < Math.min(tip, n); k++) low = Math.max(low, foot[x - d * k] ?? 0);
    return { x: x0 + (d > 0 ? x + 1 : x), y: y0 + low + 1 };
  }; // an end stands on its own row of the floor, not on that of the lowest place
  const returns = (/** @type {number} */ x, /** @type {number} */ d, /** @type {number} */ row) => {
    for (let k = 1; k <= NOTCH * tall; k++) if ((foot[x + d * k] ?? -1) >= row - STEP_UP * tall) return true;
    return false;
  }; // a notch in the sole, not another foot
  const side = (/** @type {number} */ d) => {
    // the near shoe's end, and the far shoe where it looks out behind it
    const last = d < 0 ? 0 : w - 1;
    const ok = (/** @type {number} */ x) => x >= 0 && x < w && foot[x] >= sole - FAR_UP * tall;
    let end = mid;
    let rows = [foot[mid]];
    for (let x = mid + d; x >= 0 && x < w && Math.abs(x - end) <= NOTCH * tall; x += d) {
      if (!ok(x)) continue;
      if (foot[x] < rows[0] - STEP_UP * tall) {
        if (returns(x, d, rows[0])) continue;
        break;
      }
      end = x;
      rows = [...rows, foot[x]].slice(-STEP_PX);
    }
    let far = end;
    while (ok(far + d)) far += d;
    if (far === last) return [];
    return Math.abs(far - end) >= POKE_PX ? [at(end, d), at(far, d, Math.abs(far - end))] : [at(far, d)];
  };
  const toes = side(ahead);
  const heels = side(-ahead);
  const near = { heel: heels[0] || null, toe: toes[0] || null };
  const under = { x: points.reduce((q, p) => q + p.x, 0) / 4, y: y0 + sole + 1 };
  return { sole: under, near, heels, toes };
}

/**
 * The floor, from the athlete standing side-on: the near foot stands a little nearer to the phone than the head
 * (FOOT_EDGE, src/tests/shared/standingSize.js).
 * @param {{heightCm: number, head: Pt, sole: Pt, pitchUpDeg: number, rollDeg: number, fPx: number, w: number,
 *   h: number}} o @returns {Floor|null}
 */
export function floorFromSide({ heightCm, head, sole, pitchUpDeg, rollDeg, fPx, w, h }) {
  if (!(heightCm > 0) || !(fPx > 0) || !Number.isFinite(pitchUpDeg) || !Number.isFinite(rollDeg)) return null;
  const f = { pitch: (pitchUpDeg * Math.PI) / 180, roll: (rollDeg * Math.PI) / 180, fPx, w, h };
  const a = ray(head, f).down;
  const b = ray(sole, f).down;
  return b > 0.02 && b > a ? { ...f, camH: (heightCm + a * FOOT_EDGE * heightCm) / (1 - a / b) } : null;
}

/**
 * How tall somebody standing on the floor is (cm): the same person at the landing must be as tall as at the
 * start.
 * @param {Pt} head
 * @param {Pt} sole
 * @param {Floor} f
 * @param {number} heightCm
 */
export function tallOnFloor(head, sole, f, heightCm) {
  const a = ray(head, f).down;
  const b = ray(sole, f).down;
  return b > 0.02 ? f.camH * (1 - a / b) - a * FOOT_EDGE * heightCm : null;
}

/**
 * An edge further behind the near shoe than this share of the height is not the other foot: the feet stand side
 * by side, about as wide as the shoulders at most. Own design; 28 Dec 2026: a false toe lay 46 cm behind
 * (0.31).
 */
export const FEET_APART = 0.22;

/**
 * The jump between two sets of feet, all in the px of the same picture: from the front toe to the rear heel,
 * along the way the feet went. The lowest row of a shoe is its near edge, but the tip of the toe and of the
 * heel lie in the middle of its width: half a foot width further away, on the same line of sight.
 * @param {Feet} from @param {Feet} to @param {Floor} f @param {number} heightCm
 * @returns {{cm: number, line1: Pt, line2: Pt, along: Pt, footFrom: number|null, footTo: number|null, nearerCm:
 *   number}|null} line1, line2: on the floor (cm); along: the way of the jump; footFrom, footTo: the length of
 *   the near foot (cm); nearerCm: how much nearer to the phone the landing was
 */
export function jumpOnFloor(from, to, f, heightCm) {
  const on = (/** @type {Pt|null} */ p) => {
    const q = p && onFloor(p, f);
    if (!q) return null;
    const y = q.z + (FOOT_EDGE - FOOT_MID) * heightCm;
    return { x: (q.x * y) / q.z, y };
  };
  const a = on(from.sole);
  const b = on(to.sole);
  if (!a || !b || !from.toes.length || !to.heels.length) return null;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const L = Math.hypot(dx, dy);
  if (!(L > 1)) return null; // the way of the near foot
  const along = { x: dx / L, y: dy / L };
  const d = (/** @type {Pt} */ p) => p.x * along.x + p.y * along.y;
  const most = (/** @type {Pt[]} */ v, /** @type {number} */ s, /** @type {Pt} */ foot) =>
    v
      .map(on)
      .filter(/** @returns {q is Pt} */ q => q !== null && q.y - foot.y <= FEET_APART * heightCm)
      .reduce((/** @type {Pt|null} */ p, q) => (!p || s * d(q) > s * d(p) ? q : p), null);
  const line1 = most(from.toes, 1, a);
  const line2 = most(to.heels, -1, b);
  if (!line1 || !line2) return null;
  const long = (/** @type {Feet} */ q) => {
    const h = on(q.near.heel);
    const t = on(q.near.toe);
    return h && t ? Math.hypot(h.x - t.x, h.y - t.y) : null;
  };
  return { cm: d(line2) - d(line1), line1, line2, along, footFrom: long(from), footTo: long(to), nearerCm: a.y - b.y };
}

/**
 * A place on the floor (cm) back in the picture (px), to draw a line there.
 * @param {Pt} p x: right, y: ahead
 * @param {Floor} f
 * @returns {Pt}
 */
export function floorToPicture(p, f) {
  const cp = Math.cos(f.pitch);
  const sp = Math.sin(f.pitch);
  const ahead = p.y * cp - f.camH * sp;
  const down = f.camH * cp + p.y * sp;
  const x = (f.fPx * p.x) / ahead;
  const y = (f.fPx * down) / ahead;
  const c = Math.cos(f.roll);
  const s = Math.sin(f.roll);
  return { x: x * c + y * s + f.w / 2, y: -x * s + y * c + f.h / 2 };
}
