// Sit and reach with no tools: the reach is read from sharp pictures of one recording: standing, sitting with the hands on the thighs, reaching. The phone stands in front of the feet, the
// athlete faces it: from the side the near foot and leg hide the fingertips and the far heel (27 Dec 2026: drawn test and geometry, 30 cm between the heels).
//   size   the athlete's own height, standing: with the phone's tilt it gives how high the phone is over the floor, and so the place of any point ON the floor in cm;
//   heels  the bare foot (skin that was not there in the standing picture) and, at its lower end, the dark line where it touches the floor;
//   hand   the lowest skin between the feet that was not there with the hands on the thighs.
// The reach is the distance of the fingertip from the line through both heels, on the floor, so sitting nearer to the phone than one stood changes nothing.
//
// Pure: no DOM, no clock. Pictures are {data: RGBA bytes, w, h}.

import { median } from "../core/numeric.js";

/** @typedef {{x: number, y: number}} Pt */
/** @typedef {{data: ArrayLike<number>, w: number, h: number}} Pic */
/** @typedef {{x0: number, y0: number, x1: number, y1: number}} Box */
/** @typedef {{camH: number, pitch: number, roll: number, fPx: number, w: number, h: number}} Floor  camH: cm over the floor; angles in radians */

/** Skin: red share over, green share under, brightness (r+g+b) over, and how much redder than the picture without it. Own design, set on the first front recording (one person, one room, 12 pictures). */
export const SKIN_RED = 0.375, SKIN_GREEN = 0.345, SKIN_BRIGHT = 60, SKIN_REDDER = 0.02;
/** Standing, facing the phone: the toes are this share of the height in front of the middle of the body (a foot is about 0.15 of the height; the body stands over its rear part). 8 cm of it change the phone's height by 1 cm. Own design. */
export const TOES_AHEAD = 0.1;
/** Sizes in cm: a foot and a hand are at least this wide and high; a heel is looked for this far from where it was, and twice this far from the model's ankle; the hand keeps this far from the heels; it came down at least this much from the thighs. Own design. */
export const FOOT_CM = 5, HAND_CM = 3, ANKLE_CM = 15, BESIDE_CM = 5, DOWN_CM = 5;
/** The contact line is looked for from this far over the lower end of the skin to this far under it, over this half width (cm). Far up, because a shiny floor mirrors the sole and the mirror image can count as skin (27 Dec 2026: 31 px = 5.6 cm of it); far down, because a sole in the shade can lose the colour of skin before its end (28 Dec 2026: 4 cm and more). Own design; first front recording: found within 2 px over 12 pictures. */
export const LINE_UP_CM = 8, LINE_DOWN_CM = 8, LINE_HALF_CM = 1.25;
/** The heel over the contact line is judged over this much of it (cm). With 2.5 cm, all of it in the shadow, the line was taken in only half of the pictures (28 Dec 2026, two recordings). Own design. */
export const SOLE_CM = 5;
/** The contact line is darker than this share of the heel over it (first front recording: 0.63 to 0.87), and up to it nothing is brighter than the heel by more than LINE_BRIGHT: else there is floor in between and it is only a dark spot. Own design. */
export const LINE_DARK = 0.92, LINE_BRIGHT = 1.15;
/** A fingertip is at least this wide (cm). A reach farther than this from the heel line is not a hand on the floor (cm; the scale is 0 to 53 with 23 at the heels). */
export const TIP_CM = 0.6, REACH_MOST_CM = 45;

const R = Math.PI / 180;

// ---- The floor ----

/** A point's direction: right and down for each unit ahead, in a level camera. @param {Pt} p @param {Omit<Floor, "camH">} f */
export function ray(p, f) {
  const x0 = p.x - f.w / 2, y0 = p.y - f.h / 2, c = Math.cos(f.roll), s = Math.sin(f.roll), x = x0 * c - y0 * s, y = x0 * s + y0 * c;
  const ahead = f.fPx * Math.cos(f.pitch) + y * Math.sin(f.pitch);
  return { x: x / ahead, down: (y * Math.cos(f.pitch) - f.fPx * Math.sin(f.pitch)) / ahead };
}

/** The phone's height over the floor, from a person of known height who stands on it and faces the phone. @param {{heightCm: number, head: Pt, toes: Pt, pitchUpDeg: number, rollDeg: number, fPx: number, w: number, h: number}} o  toes: their front end on the floor @returns {Floor|null} */
export function floorFrom({ heightCm, head, toes, pitchUpDeg, rollDeg, fPx, w, h }) {
  if (!(heightCm > 0) || !(fPx > 0) || !Number.isFinite(pitchUpDeg) || !Number.isFinite(rollDeg)) return null;
  const f = { pitch: pitchUpDeg * R, roll: rollDeg * R, fPx, w, h }, a = ray(head, f).down, b = ray(toes, f).down;
  return b > 0.02 && b > a ? { ...f, camH: (heightCm + a * TOES_AHEAD * heightCm) / (1 - a / b) } : null;      // toes at z = camH / b, the head over z + TOES_AHEAD
}

/** Where a point of the floor is: cm to the right of the phone and ahead of it. Null at or over the horizon. @param {Pt} p @param {Floor} f */
export function onFloor(p, f) { const r = ray(p, f); return r.down > 0.02 ? { x: f.camH / r.down * r.x, z: f.camH / r.down } : null; }

/** How many px are 1 cm across the picture at a place on the floor. @param {Pt} p @param {Floor} f */
export function pxPerCm(p, f) { const q = onFloor(p, f); return q ? f.fPx / q.z : null; }

/** The fingertip past the line through both heels, towards the phone (minus: short of it). @param {{left: Pt, right: Pt, tip: Pt}} p @param {Floor} f @returns {{cm: number, gapCm: number}|null} */
export function reachCm({ left, right, tip }, f) {
  const a = onFloor(left, f), b = onFloor(right, f), t = onFloor(tip, f); if (!a || !b || !t) return null;
  const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); if (L < 1e-6 || dx <= 0) return null;
  return { cm: ((t.x - a.x) * dz - (t.z - a.z) * dx) / L, gapCm: L };
}

/** The part of the picture that holds the feet and the hands, short of the feet or far past them. @param {Pt} left @param {Pt} right  the ankles @param {number} k  px for 1 cm there @returns {Box} */
export const feetBox = (left, right, k) => ({ x0: left.x - 25 * k, x1: right.x + 25 * k, y0: Math.min(left.y, right.y) - 45 * k, y1: Math.max(left.y, right.y) + 45 * k });

// ---- The outline of the skin ----

/** The colours of a part of the picture, each point the mean of 5 x 5. Outside the picture: its edge. @param {Pic} p @param {number} x0 @param {number} y0 @param {number} w @param {number} h */
function soft(p, x0, y0, w, h) {
  const out = [0, 1, 2].map(() => new Float32Array(w * h)), row = new Float32Array(w * (h + 4)), X = (/** @type {number} */ x) => Math.min(p.w - 1, Math.max(0, x)), Y = (/** @type {number} */ y) => Math.min(p.h - 1, Math.max(0, y));
  for (let c = 0; c < 3; c++) {
    for (let y = 0; y < h + 4; y++) { const at = Y(y + y0 - 2) * p.w; let s = 0; for (let i = -2; i <= 2; i++) s += p.data[4 * (at + X(x0 + i)) + c]; for (let x = 0; x < w; x++) { row[y * w + x] = s; s += p.data[4 * (at + X(x0 + x + 3)) + c] - p.data[4 * (at + X(x0 + x - 2)) + c]; } }
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) out[c][y * w + x] = (row[y * w + x] + row[(y + 1) * w + x] + row[(y + 2) * w + x] + row[(y + 3) * w + x] + row[(y + 4) * w + x]) / 25;
  }
  return out;
}
/** Every point becomes the largest (grow) or smallest value within `r`. @param {Uint8Array} a @param {number} w @param {number} h @param {number} r @param {boolean} grow */
function spread(a, w, h, r, grow) {
  const one = grow ? 1 : 0, b = new Uint8Array(a.length), o = new Uint8Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 1 - one; for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) if (a[y * w + i] === one) { v = one; break; } b[y * w + x] = v; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 1 - one; for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j++) if (b[j * w + x] === one) { v = one; break; } o[y * w + x] = v; }
  return o;
}

/**
 * Skin in `pic` where `ref` is less red; `shift`: where a point of ref lies in pic (the phone moved a little). Specks are taken away, small holes closed.
 * @param {Pic} pic @param {Pic} ref @param {Box} box @param {Pt} [shift] @returns {{on: Uint8Array, box: Box, w: number, h: number}}
 */
export function newSkin(pic, ref, box, shift = { x: 0, y: 0 }) {
  const x0 = Math.max(0, Math.round(box.x0)), y0 = Math.max(0, Math.round(box.y0)), x1 = Math.min(pic.w, Math.round(box.x1)), y1 = Math.min(pic.h, Math.round(box.y1)), w = Math.max(0, x1 - x0), h = Math.max(0, y1 - y0);
  const a = soft(pic, x0, y0, w, h), b = soft(ref, x0 - Math.round(shift.x), y0 - Math.round(shift.y), w, h), raw = new Uint8Array(w * h);
  for (let i = 0; i < raw.length; i++) { const s = a[0][i] + a[1][i] + a[2][i] + 12, q = b[0][i] + b[1][i] + b[2][i] + 12, r = (a[0][i] + 4) / s; if (s > SKIN_BRIGHT && r > SKIN_RED && (a[1][i] + 4) / s < SKIN_GREEN && r - (b[0][i] + 4) / q > SKIN_REDDER) raw[i] = 1; }
  const open = spread(spread(raw, w, h, 1, false), w, h, 1, true);
  return { on: spread(spread(open, w, h, 2, true), w, h, 2, false), box: { x0, y0, x1, y1 }, w, h };
}
/** @typedef {ReturnType<typeof newSkin>} Skin */

/** The connected pieces of the skin, each a list of points of the picture. @param {Skin} m @param {(x: number, y: number) => boolean} [use] @returns {Pt[][]} */
function pieces(m, use = () => true) {
  const seen = new Uint8Array(m.w * m.h), all = /** @type {Pt[][]} */ ([]), ok = (/** @type {number} */ i) => !!m.on[i] && !seen[i] && use(m.box.x0 + i % m.w, m.box.y0 + ((i / m.w) | 0));
  for (let s = 0; s < seen.length; s++) {
    if (!ok(s)) continue;
    const q = [s]; seen[s] = 1;
    for (let k = 0; k < q.length; k++) { const x = q[k] % m.w, y = (q[k] / m.w) | 0; for (const [i, j] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (i >= 0 && j >= 0 && i < m.w && j < m.h && ok(j * m.w + i)) { seen[j * m.w + i] = 1; q.push(j * m.w + i); } }
    all.push(q.map(i => ({ x: m.box.x0 + i % m.w, y: m.box.y0 + ((i / m.w) | 0) })));
  }
  return all;
}
const most = (/** @type {number[]} */ a) => a.reduce((m, v) => Math.max(m, v), -Infinity), least = (/** @type {number[]} */ a) => a.reduce((m, v) => Math.min(m, v), Infinity), middle = (/** @type {number[]} */ a) => a.slice().sort((p, q) => p - q)[a.length >> 1];

/**
 * The row where a heel touches the floor: the darkest row round the lower end of its skin (the shadow of the contact). Over it is the sole; under it the floor, or the sole's mirror image.
 * Null: no such line, or only at the end of the search. @param {Pic} pic @param {Pt} low @param {number} k  px for 1 cm
 */
function lineRow(pic, low, k) {
  const from = Math.max(0, low.y - Math.round(LINE_UP_CM * k)), to = Math.min(pic.h - 1, low.y + Math.round(LINE_DOWN_CM * k)), half = Math.round(LINE_HALF_CM * k), g = /** @type {number[]} */ ([]);
  for (let y = from; y <= to; y++) { let s = 0; for (let x = low.x - half; x <= low.x + half; x++) { const i = 4 * (y * pic.w + Math.min(pic.w - 1, Math.max(0, x))); s += pic.data[i] + pic.data[i + 1] + pic.data[i + 2]; } g.push(s); }
  let best = 1; for (let i = 1; i < g.length - 1; i++) if (g[i - 1] + g[i] + g[i + 1] < g[best - 1] + g[best] + g[best + 1]) best = i;
  const over = median(g.slice(Math.max(0, best - Math.round(SOLE_CM * k)), Math.max(1, best - Math.round(k)))), line = (g[best - 1] + g[best] + g[best + 1]) / 3;      // the heel from 1 cm to SOLE_CM over the line: closer to it lies its own shadow
  return best <= 1 || best >= g.length - 2 || line > LINE_DARK * over || g.slice(low.y - from, best).some(v => v > LINE_BRIGHT * over) ? null : from + best;
}
/** The contact line, or else the end of the skin. @param {Pic} pic @param {Pt} low @param {number} k */
const contactRow = (pic, low, k) => lineRow(pic, low, k) ?? low.y;

/** A foot goes this far towards the hands from where its heel was (cm): the heel is about 6 wide, and a foot may slide a little. Own design. */
const INNER_CM = 6;
/**
 * Where the two heels touch the floor. Sitting with the hands on the thighs the feet are the lowest skin on their side; while reaching a hand may be as low, so a foot is then the piece that ends
 * nearest to where that heel was.
 * @param {Pic} pic @param {Skin} m @param {readonly [Pt, Pt]} at  left and right in the picture: the ankles, roughly, or (known) the heels of the sitting picture @param {Floor} f @param {boolean} [known]
 * @returns {{left: Pt, right: Pt}|null}
 */
export function heelsIn(pic, m, at, f, known = false) {
  const mid = (at[0].x + at[1].x) / 2, every = known ? null : pieces(m), found = /** @type {Pt[]} */ ([]);
  for (const [side, a] of at.entries()) {
    const k = pxPerCm(a, f); if (!k) return null;
    const all = every || pieces(m, x => (side === 0 ? x < a.x + INNER_CM * k : x > a.x - INNER_CM * k));      // a hand may touch the bare leg: the foot's own side only
    let best = /** @type {{low: Pt, far: number, q: Pt[]}|null} */ (null);
    for (const q of all) {
      if (q.length < (FOOT_CM * k) ** 2) continue;
      const xs = q.map(p => p.x), ys = q.map(p => p.y), x0 = least(xs), x1 = most(xs), y = most(ys), low = { x: middle(q.filter(p => p.y >= y - Math.round(0.5 * k)).map(p => p.x)), y }, off = Math.hypot(low.x - a.x, low.y - a.y);
      if (x1 - x0 < FOOT_CM * k || y - least(ys) < FOOT_CM * k || (low.x < mid) !== (side === 0) || off > ANKLE_CM * k * (known ? 1 : 2)) continue;
      const far = known ? off : -y; if (!best || far < best.far) best = { low, far, q };
    }
    if (!best) return null;
    const y = contactRow(pic, best.low, k), there = best.q.filter(p => Math.abs(p.y - y) <= 0.5 * k).map(p => p.x);
    found.push({ x: there.length ? middle(there) : best.low.x, y });
  }
  return { left: found[0], right: found[1] };
}

/**
 * The heels of all pictures of one attempt, each looked for once more round the place where most pictures have them: a sole in the shade loses the colour of skin in single pictures. The line is found in every
 * picture on its own, so feet that really moved are still seen; a picture without a line keeps its own reading.
 * @param {Array<{pic: Pic, heels: {left: Pt, right: Pt}|null, shift: Pt}>} list  shift: where a point of the first picture lies in this one @param {Floor} f @returns {Array<{left: Pt, right: Pt}|null>}
 */
export function steadyHeels(list, f) {
  const mid = (/** @type {"left"|"right"} */ side) => { const q = list.flatMap(o => (o.heels ? [{ x: o.heels[side].x - o.shift.x, y: o.heels[side].y - o.shift.y }] : [])); return q.length ? { x: Math.round(median(q.map(p => p.x))), y: Math.round(median(q.map(p => p.y))) } : null; };
  const left = mid("left"), right = mid("right"); if (!left || !right) return list.map(o => o.heels);
  return list.map(({ pic, heels, shift }) => {
    const one = (/** @type {Pt} */ m, /** @type {Pt|undefined} */ own) => { const k = pxPerCm(m, f), p = { x: m.x + Math.round(shift.x), y: m.y + Math.round(shift.y) }, y = k ? lineRow(pic, p, k) : null; if (!k || !own) return y === null ? own : { x: p.x, y };
      const beside = Math.abs(own.x - p.x) >= LINE_HALF_CM * k ? lineRow(pic, { x: own.x, y: p.y }, k) : null;      // a foot that slid sideways: also under its own place; the lower one is the heel (28 Dec 2026: beside it lay dark trousers)
      return beside !== null && (y === null || beside > y) ? { x: own.x, y: beside } : y === null ? own : { x: p.x, y }; };
    const a = one(left, heels?.left), b = one(right, heels?.right); return a && b ? { left: a, right: b } : null;
  });
}

/** A leg may shift by this much between sitting and reaching (cm); a hand has a place at least twice CORE_CM wide, the edge of a leg that shifted has not. Own design, 28 Dec 2026 (bare shins, one person, three recordings). */
const LEG_CM = 1.5, CORE_CM = 1.2;
const isOn = (/** @type {Skin} */ m, /** @type {number} */ x, /** @type {number} */ y) => { const i = Math.round(x) - m.box.x0, j = Math.round(y) - m.box.y0; return i >= 0 && j >= 0 && i < m.w && j < m.h && !!m.on[j * m.w + i]; };
/** The skin that was not there in the other picture: hands and arms, not bare legs. The other way round: where the hands were. @param {Skin} m @param {Skin} sat @param {Pt} moved @param {number} k  px for 1 cm @returns {Skin} */
function arrived(m, sat, moved, k) {
  const wide = { ...sat, on: spread(sat.on, sat.w, sat.h, Math.round(LEG_CM * k), true) }, on = m.on.slice(); for (let i = 0; i < on.length; i++) if (on[i] && isOn(wide, m.box.x0 + i % m.w - moved.x, m.box.y0 + ((i / m.w) | 0) - moved.y)) on[i] = 0;
  const core = spread(on, m.w, m.h, Math.round(CORE_CM * k), false), only = new Uint8Array(on.length), q = { ...m, on };
  for (const p of pieces(q)) if (p.some(z => core[(z.y - m.box.y0) * m.w + z.x - m.box.x0])) for (const z of p) only[(z.y - m.box.y0) * m.w + z.x - m.box.x0] = 1;
  return { ...m, on: only };
}

/**
 * The fingertips: the lowest skin between the feet, that came down from where the hands were in the sitting picture. Also the lowest point of the left and of the right half of the hands.
 * @param {Skin} m @param {Skin} sat  the sitting picture, the same box @param {{left: Pt, right: Pt}} was  its heels @param {Pt} moved  where a point of the sitting picture lies in this one @param {{left: Pt, right: Pt}} heels @param {Floor} f
 * @returns {{tip: Pt, sides: [Pt, Pt]}|null}
 */
export function tipIn(m, sat, was, moved, heels, f) {
  const k = pxPerCm({ x: (heels.left.x + heels.right.x) / 2, y: (heels.left.y + heels.right.y) / 2 }, f); if (!k) return null;
  const hands = (/** @type {Skin} */ q, /** @type {{left: Pt, right: Pt}} */ h) => pieces(q, x => x > h.left.x + BESIDE_CM * k && x < h.right.x - BESIDE_CM * k).filter(p => p.length >= (HAND_CM * k) ** 2).flat();
  const low = (/** @type {Pt[]} */ q) => { const rows = new Map(); for (const p of q) { const r = rows.get(p.y); if (r) r.push(p.x); else rows.set(p.y, [p.x]); } const y = most([...rows].filter(([, xs]) => xs.length >= TIP_CM * k).map(([v]) => v)); return Number.isFinite(y) ? { x: middle(rows.get(y)), y: y + 1 } : null; };
  const now = hands(arrived(m, sat, moved, k), heels), tip = low(now); if (!tip) return null;
  const before = low(hands(arrived(sat, m, { x: -moved.x, y: -moved.y }, k), was)); if (before && tip.y < before.y + moved.y + DOWN_CM * k) return null;      // still on the thighs
  const near = now.filter(p => p.y > tip.y - 2 * HAND_CM * k), mid = (least(near.map(p => p.x)) + most(near.map(p => p.x))) / 2;      // the fingers only, without the arms
  return { tip, sides: [low(near.filter(p => p.x <= mid)) || tip, low(near.filter(p => p.x > mid)) || tip] };
}

/**
 * How far the picture moved between two pictures of the same place: the shift with the smallest mean difference over points outside `skip` (the person).
 * @param {Pic} a @param {Pic} b @param {Box} skip @param {number} [most] px @returns {{x: number, y: number, left: number}}  left: the mean difference that stays
 */
export function shiftOf(a, b, skip, most = 12) {
  const g = (/** @type {Pic} */ p, /** @type {number} */ x, /** @type {number} */ y) => { const i = 4 * (y * p.w + x); return p.data[i] + 2 * p.data[i + 1] + p.data[i + 2]; };
  const pts = /** @type {Array<[number, number, number]>} */ ([]);
  for (let y = most + 2; y < a.h - most - 2; y += 6) for (let x = most + 2; x < a.w - most - 2; x += 6) { if (x > skip.x0 && x < skip.x1 && y > skip.y0 && y < skip.y1) continue; const e = Math.abs(g(a, x + 1, y) - g(a, x - 1, y)) + Math.abs(g(a, x, y + 1) - g(a, x, y - 1)); if (e > 80) pts.push([x, y, e]); }
  pts.sort((p, q) => q[2] - p[2]); const use = pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / 3000)) === 0);
  let sa = 0, sb = 0; for (const [x, y] of use) { sa += g(a, x, y); sb += g(b, x, y); }
  const light = sb > 0 ? sa / sb : 1;      // the camera sets its brightness anew when somebody sits down
  let best = { x: 0, y: 0, left: Infinity };
  for (let dy = -most; dy <= most; dy++) for (let dx = -most; dx <= most; dx++) { let s = 0; for (const [x, y] of use) s += Math.min(120, Math.abs(g(a, x, y) - light * g(b, x + dx, y + dy))); s /= use.length * 4 || 1; if (s < best.left) best = { x: dx, y: dy, left: s }; }
  return best;
}
