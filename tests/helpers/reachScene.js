// Sit and reach from pictures, the phone in front of the feet: a drawn floor, two feet and two hands through a
// pinhole camera (no footage). The expected reach is where the hand was drawn.
import { floorFrom, pxPerCm } from "@src/vision/ray.js";
import { feetBox, reachCm, heelsIn, tipIn, shiftOf, TOES_AHEAD } from "@src/tests/sit-reach/handAndHeels.js";
import { newSkin } from "@src/tests/sit-reach/skin.js";
import { kept } from "./kept.js";

export const W = 1080,
  H = 1920,
  F = 1409,
  R = Math.PI / 180,
  CAM = 95,
  HEEL = 215,
  TALL = 153,
  SOLE = [120, 84, 70],
  HAND = [140, 96, 80],
  DARK = [12, 11, 11];
/**
 * @typedef {{past?: number|null, other?: number, z?: number, pitch?: number, gap?: number, turn?: number, dx?:
 *   number, line?: boolean, shine?: boolean|"brown"|"brown-left", shorts?: number|null}} Scene  shorts: bare shins,
 *   this far beside their place (cm)
 */
/**
 * A place in the room to the picture: right of the phone, over the floor, ahead (cm).
 * @param {number} x
 * @param {number} up
 * @param {number} z
 * @param {number} pitch
 */
export const see = (x, up, z, pitch) => {
  const a = pitch * R,
    dy = up - CAM,
    d = z * Math.cos(a) + dy * Math.sin(a),
    v = dy * Math.cos(a) - z * Math.sin(a);
  return { x: W / 2 + (F * x) / d, y: H / 2 - (F * v) / d };
};
const floorPixels = kept((/** @type {number} */ dx) => {
  const p = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const q = Math.imul(((x - dx + 64) >> 3) * 73 + ((y + 64) >> 3) * 179, 2654435761) >>> 28,
        v = 70 + q * 6,
        i = 4 * (y * W + x);
      p[i] = p[i + 1] = p[i + 2] = v;
    }
  return p;
});
/** The floor alone, a fresh copy to draw on. */
export const empty = (dx = 0) => ({ data: floorPixels(dx).slice(), w: W, h: H });
const STAND = empty();
/** @param {ReturnType<typeof empty>} pic @param {Array<{x: number, y: number}>} poly @param {number[]} col */
const fill = (pic, poly, col) => {
  const ys = poly.map(p => p.y);
  for (let y = Math.max(0, Math.ceil(Math.min(...ys))); y <= Math.min(H - 1, Math.max(...ys)); y++) {
    const xs = poly
      .flatMap((a, i) => {
        const b = poly[(i + 1) % poly.length];
        return a.y <= y !== b.y <= y ? [a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)] : [];
      })
      .sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (let x = Math.max(0, Math.ceil(xs[k])); x <= Math.min(W - 1, xs[k + 1]); x++)
        for (let c = 0; c < 3; c++) pic.data[4 * (y * W + x) + c] = col[c];
  }
};
/** The heels in the room. @param {Scene} o */
export const heelAt = ({ z = HEEL, gap = 30, turn = 0 }) =>
  [-1, 1].map(s => ({ x: ((s * gap) / 2) * Math.cos(turn * R), z: z + ((s * gap) / 2) * Math.sin(turn * R) }));
/**
 * Soles to the phone, dark legs behind them, hands from the lap to `past` cm beyond the heels (`other`: the left
 * hand). null: the hands on the thighs.
 * @param {Scene} o
 */
export const scene = o => {
  const {
      past = null,
      other = past ?? 0,
      z = HEEL,
      pitch = 3,
      dx = 0,
      turn = 0,
      line = true,
      shine = false,
      shorts = null,
    } = o,
    pic = empty(dx),
    at = (/** @type {number} */ x, /** @type {number} */ up, /** @type {number} */ d) => {
      const p = see(x, up, d, pitch);
      return { x: p.x + dx, y: p.y };
    };
  const slab = (
    /** @type {number} */ x,
    /** @type {number} */ d,
    /** @type {number} */ half,
    /** @type {number} */ from,
    /** @type {number} */ to,
    /** @type {number[]} */ col,
  ) => fill(pic, [at(x - half, from, d), at(x + half, from, d), at(x + half, to, d), at(x - half, to, d)], col);
  const heels = heelAt({ ...o, z });
  for (const h of heels)
    fill(
      pic,
      [
        at(h.x - 5, 0, h.z + 5),
        at(h.x + 5, 0, h.z + 5),
        at(h.x * 0.3 + 8, 14, h.z + 70),
        at(h.x * 0.3 - 8, 14, h.z + 70),
      ],
      DARK,
    );
  if (shorts !== null)
    for (const h of heels) {
      const q = h.x * 0.55 + shorts;
      fill(
        pic,
        [
          at(h.x * 0.8 + shorts - 4, 3, h.z + 6),
          at(h.x * 0.8 + shorts + 4, 3, h.z + 6),
          at(q + 5, 16, h.z + 45),
          at(q - 5, 16, h.z + 45),
        ],
        HAND,
      );
    }
  const hands = () => {
    for (const s of [-1, 1]) {
      const x = s * 4.5,
        d = past === null ? z + 45 : z - (s < 0 ? other : past) * Math.cos(turn * R),
        up = past === null ? 16 : 0;
      if (past === null) slab(s * 12, d, 4, up, up + 8, HAND);
      else
        fill(
          pic,
          [
            at(x - 3.5, 0, d),
            at(x + 3.5, 0, d),
            at(x + 3.5, 6, d + 14),
            at(x + 3, 22, d + 40),
            at(x - 3, 22, d + 40),
            at(x - 3.5, 6, d + 14),
          ],
          HAND,
        );
    }
  };
  const feet = () => {
    for (const h of heels) {
      if (shine && (shine !== "brown-left" || h.x < 0))
        slab(h.x, h.z, 3, shine === true ? -14 : -6.5, 0, shine === true ? [66, 58, 54] : [32, 26, 20]);
      slab(h.x, h.z, 3, 0, 9, SOLE);
      fill(pic, [at(h.x - 3, 8, h.z), at(h.x + 3, 8, h.z), at(h.x + 5, 23, h.z), at(h.x - 5, 23, h.z)], SOLE);
      if (line) slab(h.x, h.z, 3, -0.6, 0.4, DARK);
    }
  };
  if ((past ?? 0) > 0) {
    feet();
    hands();
  } else {
    hands();
    feet();
  }
  return pic;
};
const sitting = kept(scene);
export const read = kept((/** @type {Scene} */ o) => {
  const pitch = o.pitch ?? 3,
    floor = /** @type {any} */ (
      floorFrom({
        heightCm: TALL,
        head: see(0, TALL, 250 + TOES_AHEAD * TALL, pitch),
        toes: see(0, 0, 250, pitch),
        pitchUpDeg: pitch,
        rollDeg: 0,
        fPx: F,
        w: W,
        h: H,
      })
    ),
    stand = STAND,
    sit = sitting({ ...o, past: null, dx: 0, shorts: (o.shorts ?? null) === null ? null : 0 }),
    now = scene(o);
  const [a, b] = heelAt(o),
    ankles = /** @type {[any, any]} */ ([see(a.x + 1, 9, a.z + 8, pitch), see(b.x - 1, 9, b.z + 8, pitch)]),
    k = /** @type {number} */ (pxPerCm(ankles[0], floor)),
    area = feetBox(ankles[0], ankles[1], k);
  const s = shiftOf(stand, now, { x0: 250, y0: 900, x1: 850, y1: 1900 }),
    sat = newSkin(sit, stand, area),
    was = heelsIn(sit, sat, ankles, floor),
    skin = newSkin(now, stand, area, s),
    by = (/** @type {any} */ p, /** @type {number} */ n) => ({ x: p.x + n * s.x, y: p.y + n * s.y });
  const h = was && heelsIn(now, skin, [by(was.left, 1), by(was.right, 1)], floor, true),
    t = h && was && tipIn(skin, sat, was, s, h, floor),
    put = (/** @type {any} */ q) =>
      h && reachCm({ left: by(h.left, -1), right: by(h.right, -1), tip: by(q, -1) }, floor);
  return { floor, was, h, t, s, r: t && put(t.tip), sides: t ? t.sides.map(q => put(q)?.cm ?? NaN) : [] };
});
export const off = (/** @type {Scene} */ o) => Math.abs((read(o).r?.cm ?? NaN) - (o.past ?? NaN));

/**
 * One px along the reach is 0.55 cm here and two points are read, each to a whole px: about 1 cm; with the
 * drawing's own rounding 1.5. The handbook target is 2 cm.
 */
export const NEAR = 1.5;
