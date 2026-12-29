// Turns a picture's points so that down is down.

/** @typedef {import("../tests/shared/sidePicture.js").Feet} Feet */

/**
 * @typedef {{t: number, tall: number, x: number, low: boolean}} Look px of the upright picture: x, the middle
 *   of all foot points; low: the hips or a hand behind the heels are at the floor
 */

/**
 * A picture turned upright.
 * @param {HTMLCanvasElement} c
 * @param {number} q clockwise quarter turns
 * @param {HTMLCanvasElement} [out]
 */
export function upright(c, q, out = document.createElement("canvas")) {
  const side = q % 2 === 1;
  out.width = side ? c.height : c.width;
  out.height = side ? c.width : c.height;
  const x = /** @type {CanvasRenderingContext2D} */ (out.getContext("2d", { willReadFrequently: true }));
  x.translate(out.width / 2, out.height / 2);
  x.rotate((q * Math.PI) / 2);
  x.drawImage(c, -c.width / 2, -c.height / 2);
  x.setTransform(1, 0, 0, 1, 0, 0);
  return out;
}
