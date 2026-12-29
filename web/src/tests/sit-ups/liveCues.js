// Plain live cues for the sit-up screen (owner decision 8 Dec 2026): short words an athlete or assessor can read
// at a glance instead of angles on the picture. The numbers go in a collapsible panel. Pure: no DOM, no clock. The
// text is bilingual here (a cue is a label, not a stored result).

/** @typedef {"KEEP_KNEES_BENT"|"CURL_UP"|"GO_DOWN"} SitupCueCode */

/** @type {Readonly<Record<SitupCueCode, {en: string, hi: string}>>} */
export const SITUP_CUES = Object.freeze({
  KEEP_KNEES_BENT: { en: "Keep knees bent", hi: "घुटने मोड़कर रखें" },
  CURL_UP: { en: "Curl up", hi: "ऊपर आएँ" },
  GO_DOWN: { en: "Go down", hi: "नीचे जाएँ" },
});

/**
 * The one cue to show for the frame. Knees too straight comes first (a rule of the test); then the phase of the
 * sit-up: flat on the back = curl up, curled up = go down; in between (rising or lowering) nothing is shown:
 * null, so the athlete is never told the wrong word mid-rep.
 * @param {{postureOk?: boolean, kneeOver?: boolean, isSupineFlat?: boolean, isCurledUp?: boolean}} ev
 * @returns {SitupCueCode|null}
 */
export function situpLiveCue(ev) {
  if (!ev || !ev.postureOk) return null;
  if (ev.kneeOver === true) return "KEEP_KNEES_BENT";
  if (ev.isSupineFlat) return "CURL_UP";
  if (ev.isCurledUp) return "GO_DOWN";
  return null;
}

/**
 * The numbers behind the cue, for the collapsible panel ("Knee 95° · Torso 40°"). A dash for a number that was
 * not read.
 * @param {{kneeDeg?: number, torsoDeg?: number}} ev @param {number} kneeAmberDeg @param {"en"|"hi"} [lang]
 * @returns {string}
 */
export function situpNumbersText(ev, kneeAmberDeg, lang = "en") {
  const n = (/** @type {unknown} */ v) => (typeof v === "number" && Number.isFinite(v) ? `${v.toFixed(0)}°` : "-");
  if (lang === "hi") return `घुटना ${n(ev && ev.kneeDeg)} (${kneeAmberDeg}° या कम मोड़ें) · धड़ ${n(ev && ev.torsoDeg)}`;
  return `Knee ${n(ev && ev.kneeDeg)} (bend to ${kneeAmberDeg}° or less) · Torso ${n(ev && ev.torsoDeg)}`;
}
