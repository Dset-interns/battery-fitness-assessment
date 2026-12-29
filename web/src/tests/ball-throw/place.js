// Ball throw: a place in the world and where it is in the picture.

/** The camera, as ray() wants it. @typedef {{fPx: number, pitch: number, roll: number, w: number, h: number}} Cam */

/**
 * A place in the world in the picture (px): ray() the other way round.
 * @param {{x: number, d: number, z: number}} q
 * @param {Cam} f
 */
export function pictureOf(q, f) {
  const cp = Math.cos(f.pitch);
  const sp = Math.sin(f.pitch);
  const ahead = q.z * cp - q.d * sp;
  const down = q.d * cp + q.z * sp;
  const x = (f.fPx * q.x) / ahead;
  const y = (f.fPx * down) / ahead;
  const c = Math.cos(f.roll);
  const s = Math.sin(f.roll);
  return { x: x * c + y * s + f.w / 2, y: -x * s + y * c + f.h / 2 };
}

/** A direction (shares of the depth) in the picture (px). @param {{a: number, b: number}} p @param {Cam} f */
export const dirPx = (p, f) => pictureOf({ x: p.a, d: p.b, z: 1 }, f);

/** The px of a canvas. @param {HTMLCanvasElement} c */
export const pixelsOf = c =>
  /** @type {CanvasRenderingContext2D} */ (c.getContext("2d")).getImageData(0, 0, c.width, c.height);
