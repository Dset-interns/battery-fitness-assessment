// Height, the whole calculation. The A4 sheet gives the size of a pixel; the height is the distance from the
// ground line to the head line in pixels, times that. Two corrections and no others (owner decision 24 Dec 2026):
// the phone's tilt, and the wall distance (the top of the head is in front of the wall the sheet is on). How many
// cm each one changed is given with the result. The wall distance: a camera below the top of the head looks up at
// it, and what is nearer than the wall looks higher on it. A mark at 164 cm on the wall was read right to about 2
// cm while the student in front of it was read up to 8 cm too tall (A001, 24 Dec 2026). Pure: numbers in, numbers
// out.
import { focalPx, levelRowOf, levelScale } from "../../vision/sheet/levelScale.js";

/**
 * The wall distance (cm): how far in front of the wall the top of the head is taken to be. Fitted, not a head
 * measured with a ruler: on 24 Dec 2026 two people (tapes on the wall at their own heights, one recording each,
 * the same phone position) were read 5.6 and 3.9 cm above their tapes with no correction, which 23 and 20 cm
 * take away. It was 10 (half the length of a head), which left 3.5 and 2.3 cm. What is more than a head's half
 * is probably hair, so it has to be checked on more people, short hair too.
 */
export const HEAD_AHEAD_CM = 22;

/**
 * @typedef {{plainCm: number, tiltCm: number, wallCm: number, cm: number, tiltKnown: boolean}} LinesHeight
 *   plainCm: with no correction; tiltCm, wallCm: what the tilt and the wall distance added (minus: took off); cm:
 *   the three together
 * @param {{topY: number, groundY: number, refPx: number, refCm: number, ends: Array<{x: number, y:
 *   number}>|null, pitch0: number|null, pitchNow: number|null, W: number, H: number}} a topY, groundY: the rows
 *   of the two lines; refPx: the sheet's long side; ends: its two ends; pitch0, pitchNow: the camera's pitch when
 *   the sheet was read and now (degrees, up = +)
 * @returns {LinesHeight|null}
 */
export function linesHeight({ topY, groundY, refPx, refCm, ends, pitch0, pitchNow, W, H }) {
  if (!(refPx > 0) || !(refCm > 0) || !(groundY > topY)) return null;
  const px = groundY - topY;
  const plainCm = (px * refCm) / refPx;
  const k =
    ends && pitch0 !== null && pitchNow !== null
      ? levelScale({ refCm, ends, rawPx: refPx, pitch0 }, pitchNow, topY, groundY, W, H)
      : null;
  const tiltCm = k === null ? 0 : k * px - plainCm;
  // the slope of the line of sight to the top of the head
  const wallCm = (-HEAD_AHEAD_CM * (H / 2 - levelRowOf(topY, pitchNow ?? 0, W, H))) / focalPx(W, H);
  return { plainCm, tiltCm, wallCm, cm: plainCm + tiltCm + wallCm, tiltKnown: k !== null };
}

/**
 * The phone's tilt in words: up or down, and sideways.
 * @param {number|null} pitchUp
 * @param {number|null} rollDeg
 * @param {string} lang
 */
export function tiltWords(pitchUp, rollDeg, lang) {
  if (pitchUp === null || rollDeg === null) return lang === "hi" ? "झुकाव पता नहीं" : "Tilt unknown";
  const d = (/** @type {number} */ v) => Math.abs(v).toFixed(1);
  const p =
    Number(d(pitchUp)) === 0 ? "" : pitchUp > 0 ? (lang === "hi" ? " ऊपर" : " up") : lang === "hi" ? " नीचे" : " down";
  return lang === "hi" ? `झुकाव ${d(pitchUp)}°${p}, बगल ${d(rollDeg)}°` : `Tilt ${d(pitchUp)}°${p}, side ${d(rollDeg)}°`;
}

/** @param {number} v */
const signed = v => `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(1)}`;

/** What the tilt correction did, in cm. @param {{tiltCm: number, tiltKnown: boolean}} h @param {string} lang */
export function tiltCmWords(h, lang) {
  if (!h.tiltKnown) return lang === "hi" ? "झुकाव सुधार नहीं हुआ" : "Not corrected for tilt";
  return lang === "hi" ? `झुकाव सुधार ${signed(h.tiltCm)} सेमी` : `Tilt correction ${signed(h.tiltCm)} cm`;
}

/** What the wall distance correction did, in cm. @param {{wallCm: number}} h @param {string} lang */
export const wallCmWords = (h, lang) =>
  lang === "hi" ? `दीवार की दूरी का सुधार ${signed(h.wallCm)} सेमी` : `Wall distance correction ${signed(h.wallCm)} cm`;

/** Where the ground line came from. @param {"floor"|"heels"|"hand"} from @param {string} lang */
export function groundWords(from, lang) {
  if (from === "floor")
    return lang === "hi" ? "ज़मीन की रेखा: जहाँ दीवार फ़र्श से मिलती है" : "Ground line: where the wall meets the floor";
  if (from === "hand") return lang === "hi" ? "ज़मीन की रेखा: हाथ से रखी गई" : "Ground line: set by hand";
  return lang === "hi"
    ? "ज़मीन की रेखा: एड़ियों पर (दीवार और फ़र्श की रेखा नहीं दिखी)"
    : "Ground line: at the heels (the line between wall and floor was not seen)";
}

/**
 * The sum behind one picture, line by line. Pictures kept before the wall distance and the floor line were
 * added have neither, and show neither.
 * @param {{refPx: number, refCm: number, topY: number, groundY: number, pitchUp: number|null, roll:
 *   number|null, plainCm: number, tiltCm: number, wallCm?: number, cm: number, tiltKnown: boolean, groundFrom?:
 *   "floor"|"heels"|"hand"}} s @param {string} lang @returns {string[]}
 */
export function sumLines(s, lang) {
  const hi = lang === "hi";
  const k = s.refCm / s.refPx;
  const px = s.groundY - s.topY;
  return [
    hi
      ? `A4: ${s.refPx.toFixed(1)} पिक्सेल = ${s.refCm} सेमी, 1 पिक्सेल = ${k.toFixed(4)} सेमी`
      : `A4: ${s.refPx.toFixed(1)} pixels = ${s.refCm} cm, so 1 pixel = ${k.toFixed(4)} cm`,
    hi
      ? `सिर से ज़मीन: ${px.toFixed(0)} पिक्सेल = ${s.plainCm.toFixed(1)} सेमी`
      : `Head to ground: ${px.toFixed(0)} pixels = ${s.plainCm.toFixed(1)} cm`,
    ...(s.groundFrom ? [groundWords(s.groundFrom, lang)] : []),
    `${tiltWords(s.pitchUp, s.roll, lang)}. ${tiltCmWords(s, lang)}`,
    ...(typeof s.wallCm === "number" ? [wallCmWords({ wallCm: s.wallCm }, lang)] : []),
    hi ? `इस तस्वीर में ऊँचाई: ${s.cm.toFixed(1)} सेमी` : `Height in this picture: ${s.cm.toFixed(1)} cm`,
  ];
}
