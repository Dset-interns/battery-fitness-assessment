// Height: the room as three planes, to check one reading against another (owner request 23 Dec 2026).
// - the floor: level, `lensCm` under the camera's lens (measured once with a tape, typed in the debug settings);
// - the wall the A4 sheet is on: upright, its distance from the length of the sheet in the picture;
// - the student: upright, their distance from where the heels meet the floor.
// The height comes from the sheet. If the student does not stand at the sheet's wall, or the sheet is read wrong, that height is wrong by the same share, and one
// picture with a sheet alone cannot show it. The floor gives a second distance and a second height that do not use the sheet at all.
// How well it can work, simulated (4000 tries: rows 1.5 px, heel 0.8 cm, tilt 0.4 degrees, lens height 1 cm; wall 210 cm away): the two distances agree within 1.8 %
// (one standard deviation) with the lens 110 cm up and 2.7 % at 70 cm; the height from the floor is good to 2.5 and 4.0 cm, so it is a check and not the result. Not a field result.
// Pure: numbers in, numbers out.
import { focalPx, levelRowOf, levelLen } from "../../core/levelScale.js";
import { HEAD_FRONT_CM, HEEL_FRONT_CM } from "./heightFrame.js";

/**
 * @typedef {{sheetCm: number|null, studentCm: number|null, floorHeightCm: number|null, offPct: number|null, lensEstCm: number|null}} Planes
 *   lensEstCm: the lens above the floor, from the sheet's distance and the heels' row, taking the student as touching the wall (rough: 61 to 67 cm on 7 recordings of one set-up, 23 Dec 2026, from the sheet's known height);
 *   sheetCm: the lens to the sheet's wall; studentCm: the lens to the wall the student would be touching; floorHeightCm: the height without the sheet;
 *   offPct: how much farther the sheet's wall is than the student's, in percent (about how much too tall the sheet's height is)
 */
/**
 * @param {{ends: Array<{x: number, y: number}>|null, refPx: number, refCm: number, pitch0: number|null, topY: number, soleY: number, pitchUp: number|null, lensCm: number, W: number, H: number}} a
 *   topY, soleY: the rows of the top of the head and of the floor under the heels; pitchUp: the camera's pitch now, pitch0: when the sheet was read; lensCm: 0 when not measured
 * @returns {Planes}
 */
export function heightPlanes({ ends, refPx, refCm, pitch0, topY, soleY, pitchUp, lensCm, W, H }) {
  const f = focalPx(W, H), out = /** @type {Planes} */ ({ sheetCm: null, studentCm: null, floorHeightCm: null, offPct: null, lensEstCm: null });
  if (ends && ends.length === 2 && refPx > 0) {
    const raw = Math.hypot(ends[1].x - ends[0].x, ends[1].y - ends[0].y), lvl = raw > 0 ? levelLen(ends[0], ends[1], pitch0 || 0, W, H) * refPx / raw : 0;
    if (lvl > 0) out.sheetCm = f * refCm / lvl;
  }
  if (out.sheetCm !== null && pitchUp !== null) { const below = levelRowOf(soleY, pitchUp, W, H) - H / 2; if (below > 0) out.lensEstCm = (out.sheetCm - HEEL_FRONT_CM) * below / f; }
  if (lensCm > 0 && pitchUp !== null) {
    const below = levelRowOf(soleY, pitchUp, W, H) - H / 2, above = H / 2 - levelRowOf(topY, pitchUp, W, H);
    if (below > 0) {
      const heels = lensCm * f / below;
      out.studentCm = heels + HEEL_FRONT_CM; out.floorHeightCm = lensCm + above * (out.studentCm - HEAD_FRONT_CM) / f;
    }
  }
  if (out.sheetCm !== null && out.studentCm !== null) out.offPct = 100 * (out.sheetCm / out.studentCm - 1);
  return out;
}

/** The phone's tilt in words: up or down, and sideways. @param {number|null} pitchUp @param {number|null} rollDeg @param {string} lang */
export function tiltWords(pitchUp, rollDeg, lang) {
  if (pitchUp === null || rollDeg === null) return lang === "hi" ? "झुकाव पता नहीं" : "Tilt unknown";
  const d = (/** @type {number} */ v) => Math.abs(v).toFixed(1), p = Number(d(pitchUp)) === 0 ? "" : pitchUp > 0 ? (lang === "hi" ? " ऊपर" : " up") : (lang === "hi" ? " नीचे" : " down");
  return lang === "hi" ? `झुकाव ${d(pitchUp)}°${p}, बगल ${d(rollDeg)}°` : `Tilt ${d(pitchUp)}°${p}, side ${d(rollDeg)}°`;
}

/** The two distances in words, or "" while the lens height is not set. @param {Planes} p @param {string} lang */
export const planeWords = (p, lang) => p.sheetCm === null || p.studentCm === null ? ""
  : lang === "hi" ? `A4 ${Math.round(p.sheetCm)}, विद्यार्थी ${Math.round(p.studentCm)} सेमी` : `A4 ${Math.round(p.sheetCm)}, student ${Math.round(p.studentCm)} cm`;

/** Looking down at the feet more steeply than this (degrees), the set-up screen asks for the phone to be moved back. In 80 logged frames of four sessions (23 and 24 Dec 2026) the model's
 * heel point was 2 to 3 cm above the floor at 18 degrees, 0 at 25 and 3.5 cm below it at 29, and the result takes 3 cm above. From 2.5 m a camera at waist height looks down by about 20. */
export const STEEP_MAX_DEG = 23;
/** The line for a phone that is too close, or "". Never stops a recording. @param {number|null} lensEstCm @param {number|null} sheetCm @param {string} lang */
export function steepWords(lensEstCm, sheetCm, lang) {
  if (lensEstCm === null || sheetCm === null || !(sheetCm > 0) || Math.atan(lensEstCm / sheetCm) * 180 / Math.PI <= STEEP_MAX_DEG) return "";
  const m = (sheetCm / 100).toFixed(1);
  if (sheetCm >= 240) return lang === "hi" ? "कैमरा बहुत ऊँचा है। इसे कमर की ऊँचाई पर रखें।" : "The camera is too high. Put it at waist height.";
  return lang === "hi" ? `फ़ोन दीवार से लगभग ${m} मीटर दूर है। इसे लगभग 2.5 मीटर दूर, कमर की ऊँचाई पर रखें।` : `The phone is about ${m} m from the wall. Move it back to about 2.5 m, at waist height.`;
}
