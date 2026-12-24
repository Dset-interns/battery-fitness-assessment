// Height, the whole calculation (owner decision 24 Dec 2026: no other corrections). The A4 sheet gives the size of a pixel; the height is the distance from the ground line to
// the head line in pixels, times that. The phone's tilt is the only correction, and how many cm it changed is given with the result.
// Left out on purpose: the head and the heels stand a little in front of the wall, the heel point is not exactly on the floor. On 17 recordings of two people (23 and 24 Dec 2026)
// the version with those adjustments was off by 8.1 cm (rms) and this one by 8.3, so they had not earned their place.
// Pure: numbers in, numbers out.
import { levelScale } from "../../core/levelScale.js";

/**
 * @typedef {{plainCm: number, tiltCm: number, cm: number, tiltKnown: boolean}} LinesHeight  plainCm: with no correction; tiltCm: what the tilt correction added; cm: the two together
 * @param {{topY: number, groundY: number, refPx: number, refCm: number, ends: Array<{x: number, y: number}>|null, pitch0: number|null, pitchNow: number|null, W: number, H: number}} a
 *   topY, groundY: the rows of the two lines; refPx: the sheet's long side; ends: its two ends; pitch0, pitchNow: the camera's pitch when the sheet was read and now (degrees, up = +)
 * @returns {LinesHeight|null}
 */
export function linesHeight({ topY, groundY, refPx, refCm, ends, pitch0, pitchNow, W, H }) {
  if (!(refPx > 0) || !(refCm > 0) || !(groundY > topY)) return null;
  const px = groundY - topY, plainCm = px * refCm / refPx;
  const k = ends && pitch0 !== null && pitchNow !== null ? levelScale({ refCm, ends, rawPx: refPx, pitch0 }, pitchNow, topY, groundY, W, H) : null;
  return k === null ? { plainCm, tiltCm: 0, cm: plainCm, tiltKnown: false } : { plainCm, tiltCm: k * px - plainCm, cm: k * px, tiltKnown: true };
}

/** The phone's tilt in words: up or down, and sideways. @param {number|null} pitchUp @param {number|null} rollDeg @param {string} lang */
export function tiltWords(pitchUp, rollDeg, lang) {
  if (pitchUp === null || rollDeg === null) return lang === "hi" ? "झुकाव पता नहीं" : "Tilt unknown";
  const d = (/** @type {number} */ v) => Math.abs(v).toFixed(1), p = Number(d(pitchUp)) === 0 ? "" : pitchUp > 0 ? (lang === "hi" ? " ऊपर" : " up") : (lang === "hi" ? " नीचे" : " down");
  return lang === "hi" ? `झुकाव ${d(pitchUp)}°${p}, बगल ${d(rollDeg)}°` : `Tilt ${d(pitchUp)}°${p}, side ${d(rollDeg)}°`;
}

/** What the tilt correction did, in cm. @param {LinesHeight} h @param {string} lang */
export function tiltCmWords(h, lang) {
  if (!h.tiltKnown) return lang === "hi" ? "झुकाव सुधार नहीं हुआ" : "Not corrected for tilt";
  const v = `${h.tiltCm < 0 ? "−" : "+"}${Math.abs(h.tiltCm).toFixed(1)}`;
  return lang === "hi" ? `झुकाव सुधार ${v} सेमी` : `Tilt correction ${v} cm`;
}

/**
 * The sum behind one picture, line by line.
 * @param {{refPx: number, refCm: number, topY: number, groundY: number, pitchUp: number|null, roll: number|null} & LinesHeight} s @param {string} lang @returns {string[]}
 */
export function sumLines(s, lang) {
  const hi = lang === "hi", k = s.refCm / s.refPx, px = s.groundY - s.topY;
  return [
    hi ? `A4: ${s.refPx.toFixed(1)} पिक्सेल = ${s.refCm} सेमी, 1 पिक्सेल = ${k.toFixed(4)} सेमी` : `A4: ${s.refPx.toFixed(1)} pixels = ${s.refCm} cm, so 1 pixel = ${k.toFixed(4)} cm`,
    hi ? `सिर से ज़मीन: ${px.toFixed(0)} पिक्सेल = ${s.plainCm.toFixed(1)} सेमी` : `Head to ground: ${px.toFixed(0)} pixels = ${s.plainCm.toFixed(1)} cm`,
    `${tiltWords(s.pitchUp, s.roll, lang)}. ${tiltCmWords(s, lang)}`,
    hi ? `इस तस्वीर में ऊँचाई: ${s.cm.toFixed(1)} सेमी` : `Height in this picture: ${s.cm.toFixed(1)} cm`,
  ];
}
