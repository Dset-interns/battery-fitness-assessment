// Broad jump, after the recording: the phone may have moved between the pictures, so everything is brought into the
// px of
// one of them, the last one before the take-off, and the edges of the feet are found there.
import { athleteAt, feetOf } from "../shared/sidePicture.js";
import { back, matchPictures, toB } from "../shared/matchPictures.js";

/** @typedef {import("./shots.js").Shot} Shot */
/** @typedef {import("../shared/sidePicture.js").Pt} Pt */
/** @typedef {import("../shared/sidePicture.js").Match} Match */
/** @typedef {import("../shared/sidePicture.js").Feet} Feet */
/** @typedef {{s: Shot, e: Feet|null}} Edged a picture and the feet in it, null when they were not found */
/** @typedef {ReturnType<typeof alignShots>} Aligned */

const NO_HAND = { x0: 0, x1: 0, y0: 0, y1: 0 };

/** @param {Shot} base @param {Shot[]} shots */
export function alignShots(base, shots) {
  const W = base.pic.width;
  const H = base.pic.height;
  const picOf = (/** @type {Shot} */ s) => ({ data: s.pic.data, w: W, h: H });
  const moves = /** @type {Map<Shot, Match|null>} */ (new Map([[base, { c: 1, s: 0, x: 0, y: 0, n: 999, share: 1 }]]));
  for (const s of shots)
    if (!moves.has(s)) moves.set(s, matchPictures(picOf(base), picOf(s), [base.box, s.box, NO_HAND])); // base to s
  const moveOf = (/** @type {Shot} */ s) => moves.get(s) || null;

  /**
   * A point of picture s in the px of the base. Only for a picture that could be matched.
   * @param {Shot} s
   * @param {Pt} p
   */
  const toBase = (s, p) => toB(p, back(/** @type {Match} */ (moveOf(s))));

  /**
   * The feet in picture s: what differs from picture `empty`, where nobody stands at that place. In px of the base.
   * @param {Shot} s @param {Shot} empty @returns {Feet|null}
   */
  function edgesOf(s, empty) {
    const ms = moveOf(s);
    const me = moveOf(empty);
    if (!ms || !me) return null;
    const inv = back(ms);
    const over = {
      c: me.c * inv.c - me.s * inv.s,
      s: me.s * inv.c + me.c * inv.s,
      ...toB({ x: inv.x, y: inv.y }, me),
      n: 0,
      share: 0,
    };
    const e = feetOf(athleteAt(picOf(s), picOf(empty), over), s.points, s.shins, s.tall);
    if (!e) return null;
    const to = (/** @type {Pt} */ p) => toB(p, inv);
    return {
      sole: to(e.sole),
      near: { heel: e.near.heel && to(e.near.heel), toe: e.near.toe && to(e.near.toe) },
      heels: e.heels.map(to),
      toes: e.toes.map(to),
    };
  }
  return {
    W,
    H,
    /** So many pictures show another part of the room, or nothing to hold on to. */
    lost: [...moves.values()].filter(m => !m).length,
    moveOf,
    toBase,
    /** @param {Shot[]} list @param {Shot} empty @returns {Edged[]} */
    withEdges: (list, empty) => list.map(s => ({ s, e: edgesOf(s, empty) })),
  };
}
