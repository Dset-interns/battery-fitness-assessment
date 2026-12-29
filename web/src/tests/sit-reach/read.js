// Sit and reach, after the recording: the kept pictures (standing, sitting, reaching) are read and give the reach
// (src/tests/sit-reach/handAndHeels.js). The pose model only says where to look: the standing person's head and toes,
// and
// the sitting person's ankles. The heels and the fingertip come from the outline of the skin.
import { median } from "../../shared/numeric.js";
import { maskTopInBand } from "../../vision/heightVertex.js";
import { floorFrom, onFloor, pxPerCm } from "../../vision/ray.js";
import { REACH_MOST_CM, feetBox, heelsIn, reachCm, shiftOf, steadyHeels, tipIn } from "./handAndHeels.js";
import { newSkin } from "./skin.js";
/** @typedef {import("./handAndHeels.js").Pt} Pt */
/** @typedef {import("./handAndHeels.js").Pic} Pic */
/** @typedef {import("./handAndHeels.js").Box} Box */

/**
 * The line through the heels may be turned by this much from square to the phone (degrees). First front
 * recording: about 12. Own design.
 */
const TURNED_DEG = 30;

/**
 * The phone may move by this much between two pictures (px); the mean difference that may stay when they are
 * laid on each other (of 255; first recording: 11). Own design.
 */
export const SHIFT_MOST = 20;
const LEFT_MOST = 30;

export const phoneMoved = (/** @type {{x: number, y: number, left: number}} */ s) =>
  Math.max(Math.abs(s.x), Math.abs(s.y)) >= SHIFT_MOST || s.left > LEFT_MOST;

/** @typedef {{ok: false, why: "size"|"sit"|"heels"|"hand"|"moved"|"turned", note: Record<string, any>}} ReachUnread */
/**
 * @typedef {{ok: true, cm: number, spreadCm: number, gapCm: number, unevenCm: number, feetMovedCm: number|null,
 *   seen: number, of: number, note: Record<string, any>}} ReachRead spreadCm: between the pictures of the hold;
 *   unevenCm: one hand ahead of the other
 */

/**
 * The part of the picture in which the two pictures differ: where the person is in either of them.
 * @param {Pic} a
 * @param {Pic} b
 * @returns {Box|null}
 */
export function changedBox(a, b) {
  const N = 24;
  const W = Math.floor(a.w / N);
  const H = Math.floor(a.h / N);
  const on = /** @type {Array<[number, number]>} */ ([]);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      let s = 0;
      let n = 0;
      for (let y = 2; y < N; y += 5)
        for (let x = 2; x < N; x += 5) {
          const k = 4 * ((j * N + y) * a.w + i * N + x);
          s +=
            Math.abs(a.data[k] - b.data[k]) +
            Math.abs(a.data[k + 1] - b.data[k + 1]) +
            Math.abs(a.data[k + 2] - b.data[k + 2]);
          n += 3;
        }
      if (s / n > 22) on.push([i, j]);
    }
  const near = on.filter(([i, j]) => on.filter(([p, q]) => Math.abs(p - i) <= 1 && Math.abs(q - j) <= 1).length >= 5);
  if (!near.length) return null;
  const xs = near.map(c => c[0]);
  const ys = near.map(c => c[1]);
  return {
    x0: Math.min(...xs) * N,
    y0: Math.min(...ys) * N,
    x1: (Math.max(...xs) + 1) * N,
    y1: (Math.max(...ys) + 1) * N,
  };
}

/**
 * The model on one part of a picture, made larger: joints in px of the whole picture and the outline of that
 * part.
 * @param {HTMLCanvasElement} c @param {Box} box @param {{detect: (c: HTMLCanvasElement) => any}} pose @param
 *   {(m: any) => any} readMask
 */
function look(c, box, pose, readMask) {
  const w = Math.round(box.x1 - box.x0);
  const h = Math.round(box.y1 - box.y0);
  const k = Math.min(2, 1100 / Math.max(w, h));
  const z = document.createElement("canvas");
  z.width = Math.round(w * k);
  z.height = Math.round(h * k);
  /** @type {CanvasRenderingContext2D} */ (z.getContext("2d")).drawImage(
    c,
    box.x0,
    box.y0,
    w,
    h,
    0,
    0,
    z.width,
    z.height,
  );
  const r = pose.detect(z);
  const lm = (r.landmarks || [])[0];
  const m = (r.segmentationMasks || [])[0];
  const raw = lm && m ? readMask(m) : null;
  const mask = raw ? { ...raw, data: Array.from(raw.data) } : null; // copied: the model reuses its own
  (r.segmentationMasks || []).forEach((/** @type {any} */ q) => q.close());
  return lm
    ? {
        at: (/** @type {number} */ i) => ({
          x: box.x0 + lm[i].x * w,
          y: box.y0 + lm[i].y * h,
          v: lm[i].visibility ?? 0,
        }),
        mask,
        box,
        w,
        h,
      }
    : null;
}

/** @typedef {NonNullable<ReturnType<typeof look>>} Look */

/**
 * The top of the head and the front end of the toes, standing and facing the phone.
 * @param {Look} q
 * @returns {{head: Pt, toes: Pt}|null}
 */
export function standIn({ at, mask, box, w, h }) {
  const nose = at(0);
  const ankles = (at(27).y + at(28).y) / 2;
  const hips = (at(23).y + at(24).y) / 2;
  const tall = ankles - nose.y;
  if (!mask || !(tall > 0) || !(ankles - hips > 0.35 * tall)) return null; // not standing
  const top = maskTopInBand(
    mask,
    w,
    h,
    (at(7).x + at(8).x) / 2 - box.x0,
    0.05 * tall,
    nose.y - box.y0 - 0.2 * tall,
    nose.y - box.y0,
  );
  if (top === null) return null;
  const on = (/** @type {number} */ x, /** @type {number} */ y) => {
    const c = Math.floor(((x - box.x0) * mask.w) / w);
    const r = Math.floor(((y - box.y0) * mask.h) / h);
    return c >= 0 && r >= 0 && c < mask.w && r < mask.h && mask.data[r * mask.w + c] > mask.thr;
  };
  const toes = [31, 32].map(i => {
    const p = at(i);
    const reach = 0.04 * tall;
    let y = p.y;
    if (on(p.x, y)) {
      while (y < p.y + reach && on(p.x, y)) y++;
    } else {
      while (y > p.y - reach && !on(p.x, y)) y--;
    }
    return { x: p.x, y };
  }); // to the lower edge of the outline; a shiny floor may not carry it far
  return {
    head: { x: nose.x, y: box.y0 + top },
    toes: { x: (toes[0].x + toes[1].x) / 2, y: (toes[0].y + toes[1].y) / 2 },
  };
}

/**
 * @param {{stand: HTMLCanvasElement, sit: HTMLCanvasElement, reach: HTMLCanvasElement[]}} shots
 * @param {{pose: {detect: (c: HTMLCanvasElement) => any}, readMask: (m: any) => any, heightCm: number,
 *   pitchUpDeg: number, rollDeg: number, fPx: number, onProgress?: (p: number) => void}} o the tilt while
 *   standing
 * @returns {Promise<ReachRead|ReachUnread>}
 */
export async function readReach(shots, o) {
  const pic = (/** @type {HTMLCanvasElement} */ c) => ({
    data: /** @type {CanvasRenderingContext2D} */ (c.getContext("2d", { willReadFrequently: true })).getImageData(
      0,
      0,
      c.width,
      c.height,
    ).data,
    w: c.width,
    h: c.height,
  });
  const rest = () => new Promise(r => setTimeout(r, 0));
  const note = /** @type {Record<string, any>} */ ({});
  const W = shots.stand.width;
  const H = shots.stand.height;
  const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
  const stand = pic(shots.stand);
  const sit = pic(shots.sit);
  const who = changedBox(stand, sit);
  if (!who) return { ok: false, why: "sit", note };
  const pad = 0.12 * (who.y1 - who.y0);
  const box = {
    x0: Math.max(0, Math.round(who.x0 - pad)),
    y0: Math.max(0, Math.round(who.y0 - pad)),
    x1: Math.min(W, Math.round(who.x1 + pad)),
    y1: Math.min(H, Math.round(who.y1 + pad)),
  };
  const whole = { x0: 0, y0: 0, x1: W, y1: H };
  note.box = box;
  o.onProgress?.(0.1);
  await rest();
  const first = (/** @type {HTMLCanvasElement} */ c, /** @type {(q: Look) => any} */ use) => {
    for (const b of [box, whole]) {
      const q = look(c, b, o.pose, o.readMask);
      const u = q && use(q);
      if (u) return u;
    }
    return null;
  };
  const up = first(shots.stand, standIn);
  const floor =
    up &&
    floorFrom({
      heightCm: o.heightCm,
      head: up.head,
      toes: up.toes,
      pitchUpDeg: o.pitchUpDeg,
      rollDeg: o.rollDeg,
      fPx: o.fPx,
      w: W,
      h: H,
    });
  note.up = up && { headY: r1(up.head.y), toesY: r1(up.toes.y) };
  if (!floor) return { ok: false, why: "size", note };
  note.phoneCm = r1(floor.camH);
  o.onProgress?.(0.3);
  await rest();
  const ankles = first(shots.sit, q => {
    const [a, b] = [q.at(27), q.at(28)].sort((c, d) => c.x - d.x);
    const k = pxPerCm({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, floor);
    return k && b.x - a.x > 10 * k ? { left: a, right: b, k } : null;
  });
  if (!ankles) return { ok: false, why: "sit", note };
  const { left, right, k } = ankles;
  const two = /** @type {[Pt, Pt]} */ ([left, right]);
  const area = feetBox(left, right, k);
  const toSit = shiftOf(stand, sit, box, SHIFT_MOST);
  note.ankles = [left, right].map(p => [r1(p.x), r1(p.y)]);
  note.shift = [toSit.x, toSit.y, r1(toSit.left)];
  if (phoneMoved(toSit)) return { ok: false, why: "moved", note };
  const sat = newSkin(sit, stand, area, toSit);
  const sit1 = heelsIn(sit, sat, two, floor);
  const by = (/** @type {Pt} */ p, /** @type {Pt} */ s) => ({ x: p.x + s.x, y: p.y + s.y });
  const back = (/** @type {Pt} */ p, /** @type {Pt} */ s) => ({ x: p.x - s.x, y: p.y - s.y });
  if (!sit1) return { ok: false, why: "heels", note };
  const holds = [];
  for (const c of shots.reach) {
    const p = pic(c);
    const s = shiftOf(stand, p, box, SHIFT_MOST);
    const m = { x: s.x - toSit.x, y: s.y - toSit.y };
    if (phoneMoved(s)) return { ok: false, why: "moved", note };
    const skin = newSkin(p, stand, area, s);
    holds.push({
      pic: p,
      s,
      m,
      skin,
      heels: heelsIn(p, skin, [by(sit1.left, m), by(sit1.right, m)], floor, true),
      shift: s,
    });
    await rest();
  }
  const [seated, ...held] = steadyHeels([{ pic: sit, heels: sit1, shift: toSit }, ...holds], floor);
  const was = seated || sit1;
  note.sat = was;
  const got = [];
  let noHeels = 0;
  let turned = 0;
  note.reads = [];
  o.onProgress?.(0.4);
  await rest();
  for (const [i, { s, m, skin }] of holds.entries()) {
    const h = held[i];
    const t = h && tipIn(skin, sat, was, m, h, floor);
    if (!h) noHeels++;
    const L = h && back(h.left, s);
    const Q = h && back(h.right, s);
    // everything in the standing picture's place: its tilt holds
    const put = (/** @type {Pt} */ q) => (L && Q ? reachCm({ left: L, right: Q, tip: back(q, s) }, floor) : null);
    const v = t && put(t.tip);
    const a = L && onFloor(L, floor);
    const b = Q && onFloor(Q, floor);
    const skew = a && b ? (Math.atan2(Math.abs(b.z - a.z), b.x - a.x) * 180) / Math.PI : 0;
    const sides = t ? t.sides.map(q => put(q)?.cm ?? NaN) : [];
    const moves =
      L && Q
        ? [
            reachCm({ left: L, right: Q, tip: back(was.left, toSit) }, floor),
            reachCm({ left: L, right: Q, tip: back(was.right, toSit) }, floor),
          ].map(q => (q ? Math.abs(q.cm) : NaN))
        : [];
    if (skew > TURNED_DEG) turned++;
    else if (v && Math.abs(v.cm) <= REACH_MOST_CM)
      got.push({ ...v, uneven: Math.abs(sides[0] - sides[1]), moved: moves.length ? Math.max(...moves) : null });
    note.reads.push({
      heels: h && [h.left.x, h.left.y, h.right.x, h.right.y],
      tip: t && [t.tip.x, t.tip.y],
      cm: v && r1(v.cm),
      gap: v && r1(v.gapCm),
      skew: r1(skew),
      sides: sides.map(r1),
      shift: [s.x, s.y],
    });
    o.onProgress?.(0.4 + (0.6 * (i + 1)) / shots.reach.length);
    await rest();
  }
  const half = shots.reach.length / 2;
  if (!got.length || got.length < half)
    return {
      ok: false,
      why: turned >= half && turned ? "turned" : noHeels >= half && noHeels ? "heels" : "hand",
      note,
    };
  const cms = got.map(g => g.cm);
  const moves = got.map(g => g.moved).filter(g => g !== null && Number.isFinite(g));
  const uneven = got.map(g => g.uneven).filter(Number.isFinite);
  return {
    ok: true,
    cm: median(cms),
    spreadCm: Math.max(...cms) - Math.min(...cms),
    gapCm: median(got.map(g => g.gapCm)),
    unevenCm: uneven.length ? median(uneven) : 0,
    feetMovedCm: moves.length ? median(/** @type {number[]} */ (moves)) : null,
    seen: got.length,
    of: shots.reach.length,
    note,
  };
}
