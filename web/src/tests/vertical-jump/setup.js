// Vertical jump: the camera set-up screen (the shared one, src/tests/shared/setupSheet.js): where the phone
// stands, and the athlete's height, which gives the size (no sheet, no wall, no tape). Page wiring only: nothing
// here measures.
import { ICON } from "../../ui/parts/kit.js";
import { bindSetupSheet, setupSheetHtml } from "../shared/setupSheet.js";
import { JA_TILT_MAX_DEG } from "./analysisLimits.js";

/** @param {string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);

/**
 * The phone leans more than a jump may be filmed with: the same limit the result is judged by.
 * @param {number|null} pitchUp
 */
export const jumpLeans = pitchUp => pitchUp !== null && Math.abs(pitchUp) > JA_TILT_MAX_DEG;

/** @param {string} lang */
export const jumpSetupHtml = lang =>
  setupSheetHtml(lang, null, {
    rows: [
      { id: "vjView", icon: ICON.camera, title: L(lang, "Room to jump", "कूदने की जगह"), fixed: true },
      { id: "vjHeight", icon: ICON.ruler, title: L(lang, "Height", "ऊँचाई"), fixed: true },
    ],
  });

/**
 * @typedef {import("../shared/setupSheet.js").SetupState & {heightCm: number|null}} JumpState heightCm: the
 *   athlete's measured height
 */

/** @param {JumpState} s @param {string} lang @returns {import("../shared/setupSheet.js").SetupWords} */
export function jumpSetupWords(s, lang) {
  const has = s.heightCm !== null;
  const leans = s.problem === "phone";
  const tick = s.declNeeded ? L(lang, "Before Done: tick both statements.", "हो गया से पहले: दोनों कथनों पर टिक करें।") : "";
  const warn = has
    ? ""
    : L(
        lang,
        "The height is not measured yet: the result is amber at best. Do the Height test first.",
        "ऊँचाई अभी नापी नहीं गई: नतीजा अधिकतम एम्बर होगा। पहले ऊँचाई टेस्ट करें।",
      );
  return {
    pill: leans
      ? L(lang, "Stand the phone up straight", "फ़ोन को सीधा खड़ा करें")
      : has
        ? L(lang, "Ready", "तैयार")
        : L(lang, "Height missing", "ऊँचाई नहीं है"),
    good: has && !leans,
    a4: "",
    ground: "",
    problem: leans ? L(lang, "The phone is leaning. Stand it up straight.", "फ़ोन झुका है। इसे सीधा खड़ा करें।") : "",
    rows: {
      vjView: L(
        lang,
        "Phone upright on a stand, about 1 m high, 3 m away. Space above the raised hand.",
        "फ़ोन स्टैंड पर सीधा, लगभग 1 मीटर ऊँचा, 3 मीटर दूर। उठे हाथ के ऊपर जगह।",
      ),
      vjHeight: has ? `${s.heightCm} cm` : L(lang, "Not measured", "नापी नहीं गई"),
    },
    need: [warn, tick].filter(Boolean).join("\n"),
    done: s.ready && !leans,
  };
}

/** @param {Document} doc @param {Omit<Parameters<typeof bindSetupSheet>[1], "words"|"rows">} o */
export const bindJumpSetup = (doc, o) =>
  bindSetupSheet(doc, { ...o, words: jumpSetupWords, rows: ["vjView", "vjHeight"] });
