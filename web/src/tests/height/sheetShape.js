// Height: is what was found really the whole A4 sheet, and only the sheet? An A4 sheet is 1.414 times as long as
// it is wide; 1 % on its length is about 1.5 cm of height. Twelve recordings of one student on 23 Dec 2026 (A001,
// height given as 152 cm): with the phone's tilt taken out, the four lowest readings (144.2 to 148.1 cm) were the
// only four whose sheet was more than 2 % off that shape; the other eight (149.0 to 160.5) were within it. The
// limit was chosen from the same twelve, so it is not yet proven on others. In one of the recordings the same
// sheet was read as 136 px where its edges were strong and 140.5 px in single pictures with a very weak edge, by
// turns. Pure: numbers in, numbers out.
import { focalPx } from "../../vision/sheet/levelScale.js";

/**
 * The most the shape may be off (share), and the weakest edge (grey levels) a single picture's sheet may have;
 * a weaker one is left to the averaged search.
 */
export const SHAPE_TOL = 0.02;
export const PLAIN_EDGE_MIN = 10;

/** @typedef {{x: number, y: number}} Pt */
/**
 * The long side over the short side as a level camera would see it on an upright wall.
 * @param {Pt[]} c the corners in order round the sheet @param {number|null} pitchUp degrees, up = + @param
 *   {number} W @param {number} H @returns {number|null}
 */
export function sheetShape(c, pitchUp, W, H) {
  if (!Array.isArray(c) || c.length !== 4) return null;
  const f = focalPx(W, H);
  const a = ((pitchUp || 0) * Math.PI) / 180;
  const q = c.map(p => {
    const X = (p.x - W / 2) / f;
    const Y = (H / 2 - p.y) / f;
    const z = Math.cos(a) - Y * Math.sin(a);
    return { x: X / z, y: (Y * Math.cos(a) + Math.sin(a)) / z };
  });
  const s = [0, 1, 2, 3].map(i => Math.hypot(q[(i + 1) % 4].x - q[i].x, q[(i + 1) % 4].y - q[i].y));
  const u = s[0] + s[2];
  const v = s[1] + s[3];
  return Math.min(u, v) > 0 ? Math.max(u, v) / Math.min(u, v) : null;
}

/** @param {number|null} shape @returns {boolean} */
export const shapeOk = shape => shape !== null && Math.abs(shape / Math.SQRT2 - 1) <= SHAPE_TOL;

// How far the phone is turned to one side is NOT read from the sheet. It was tried (24 Dec 2026, from the sheet's
// left and right sides) and taken out: a corner read half a pixel wrong makes a straight phone look turned by 4
// degrees or more in 54 of 100 made-up looks, and on the phone a straight one read as 24 degrees while the sheet's
// own shape ruled that out.
