// Height: is what was found really the whole A4 sheet, and only the sheet? An A4 sheet is 1.414 times as long as it is wide; 1 % on its length is about 1.5 cm of height.
// Twelve recordings of one student on 23 Dec 2026 (A001, height given as 152 cm): with the phone's tilt taken out, the four lowest readings (144.2 to 148.1 cm) were the only
// four whose sheet was more than 2 % off that shape; the other eight (149.0 to 160.5) were within it. The limit was chosen from the same twelve, so it is not yet proven on others.
// In one of the recordings the same sheet was read as 136 px where its edges were strong and 140.5 px in single pictures with a very weak edge, by turns.
// Pure: numbers in, numbers out.
import { focalPx } from "../../core/levelScale.js";

/** The most the shape may be off (share), and the weakest edge (grey levels) a single picture's sheet may have; a weaker one is left to the averaged search. */
export const SHAPE_TOL = 0.02, PLAIN_EDGE_MIN = 10;

/** @typedef {{x: number, y: number}} Pt */
/**
 * The long side over the short side as a level camera would see it on an upright wall.
 * @param {Pt[]} c  the corners in order round the sheet @param {number|null} pitchUp degrees, up = + @param {number} W @param {number} H @returns {number|null}
 */
export function sheetShape(c, pitchUp, W, H) {
  if (!Array.isArray(c) || c.length !== 4) return null;
  const f = focalPx(W, H), a = (pitchUp || 0) * Math.PI / 180;
  const q = c.map(p => { const X = (p.x - W / 2) / f, Y = (H / 2 - p.y) / f, z = Math.cos(a) - Y * Math.sin(a); return { x: X / z, y: (Y * Math.cos(a) + Math.sin(a)) / z }; });
  const s = [0, 1, 2, 3].map(i => Math.hypot(q[(i + 1) % 4].x - q[i].x, q[(i + 1) % 4].y - q[i].y)), u = s[0] + s[2], v = s[1] + s[3];
  return Math.min(u, v) > 0 ? Math.max(u, v) / Math.min(u, v) : null;
}

/** @param {number|null} shape @returns {boolean} */
export const shapeOk = shape => shape !== null && Math.abs(shape / Math.SQRT2 - 1) <= SHAPE_TOL;

/** The phone is said to be turned from this angle on (degrees), read over this many looks. A phone turned to one side makes one side of the wall look nearer, and with it a student who
 * stands beside the sheet: about 1 cm of height for every 3 degrees. On the six recordings of 24 Dec 2026 the one that was turned read 6 degrees, the others under 2. */
export const YAW_WARN_DEG = 4, YAW_LOOKS = 5;
/**
 * How far the camera is turned from square to the wall (degrees), from the sheet's left and right sides: the nearer one looks longer.
 * + when the right side is nearer, so the phone has to be turned to the right. Rough: half a pixel on one side is about 3 degrees, so the middle of several looks is used.
 * @param {Pt[]|null|undefined} c  the corners in order round the sheet @param {number} W @param {number} H @returns {number|null}
 */
export function sheetYawDeg(c, W, H) {
  if (!Array.isArray(c) || c.length !== 4) return null;
  const s = [0, 1, 2, 3].map(i => { const a = c[i], b = c[(i + 1) % 4]; return { x: (a.x + b.x) / 2, dx: Math.abs(b.x - a.x), dy: Math.abs(b.y - a.y) }; });
  const up = s.filter(q => q.dy > q.dx).sort((a, b) => a.x - b.x), flat = s.filter(q => q.dy <= q.dx); if (up.length !== 2 || flat.length !== 2) return null;
  const h = (up[0].dy + up[1].dy) / 2, w = (flat[0].dx + flat[1].dx) / 2, tall = h > w ? Math.SQRT2 : Math.SQRT1_2, sin = (up[1].dy - up[0].dy) * focalPx(W, H) * tall / (h * h);
  return Math.abs(sin) < 1 ? Math.asin(sin) * 180 / Math.PI : null;
}
/** The turn the phone is said to have now: the middle of the last looks, or null while it is small or not known. @param {number[]} looks @returns {number|null} */
export function yawToSay(looks) {
  if (looks.length < YAW_LOOKS) return null;
  const m = [...looks].sort((a, b) => a - b)[looks.length >> 1];
  return Math.abs(m) >= YAW_WARN_DEG ? m : null;
}
