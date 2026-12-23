// Height: the short words shown live on the camera while the athlete stands (one line, said the way a PE teacher would say it).
// The longer sentence for each check is the reason text in src/core/reasons.js, so a stored result and the live screen use the same words.
// Plain text only: no emoji, no capitals for shouting, no brackets. Pure data and one lookup.

/** @typedef {"en"|"hi"} Lang */

/** Short live cue for each check that stops a reading, in English and Hindi. */
export const HEIGHT_CUES = Object.freeze({
  GATE_A4_MARKER: ["Set the A4 sheet first", "पहले A4 शीट सेट करें"],
  GATE_STEP_INTO_VIEW_BODY: ["Show the whole body, head to heels", "सिर से एड़ी तक पूरा शरीर दिखाएँ"],
  GATE_FACE_CAMERA: ["Face the camera", "कैमरे की ओर मुँह करें"],
  GATE_NOT_UPRIGHT: ["Stand up straight", "सीधे खड़े हों"],
  GATE_HEAD_CUT_OFF: ["Head is out of the picture", "सिर तस्वीर से बाहर है"],
  GATE_HOLD_STILL: ["Stand still", "स्थिर खड़े रहें"],
  GATE_FEET_BLOCKED: ["Feet are hidden", "पैर छिपे हुए हैं"],
  GATE_FEET_CUT_OFF: ["Feet are out of the picture", "पैर तस्वीर से बाहर हैं"],
  TOO_FAR: ["Move the phone closer", "फ़ोन पास रखें"],
  GATE_LEANING: ["Stand straight, weight on both feet", "सीधे खड़े हों, दोनों पैरों पर वज़न"],
  MEASURING: ["Measuring, stand still", "माप रहे हैं, स्थिर रहें"],
});

/**
 * The short cue for a check, in the language asked for (English when the code is unknown).
 * @param {string} code
 * @param {Lang|string} lang
 * @returns {string}
 */
export function heightCue(code, lang) {
  const c = /** @type {Record<string, readonly string[]>} */ (HEIGHT_CUES)[code];
  if (!c) return lang === "hi" ? "स्थिर खड़े रहें" : "Stand still";
  return lang === "hi" ? c[1] : c[0];
}
