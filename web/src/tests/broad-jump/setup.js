// Broad jump: the camera set-up screen (the shared one, src/tests/shared/setupSheet.js): where the phone stands,
// and the athlete's height, which gives the size. No sheet, no tape line, nothing to drag (user, 28 Dec 2026).
// Page wiring only: nothing here measures.
import { ICON } from "../../ui/parts/kit.js";
import { bindSetupSheet, setupSheetHtml } from "../shared/setupSheet.js";
import { ROLL_MOST_DEG, TILT_MOST_DEG } from "../shared/phoneLean.js";

/** @param {string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);

/**
 * The phone leans more than a jump may be filmed with: the same limits the result is judged by.
 * @param {{pitchUp: number, roll: number}|null} tilt
 */
export const broadLeans = tilt =>
  tilt !== null && (Math.abs(tilt.pitchUp) > TILT_MOST_DEG || Math.abs(tilt.roll) > ROLL_MOST_DEG);

/** @param {string} lang */
export const bjumpSetupHtml = lang =>
  setupSheetHtml(lang, null, {
    rows: [
      { id: "bjView", icon: ICON.camera, title: L(lang, "Room to jump", "कूदने की जगह"), fixed: true },
      { id: "bjHeight", icon: ICON.ruler, title: L(lang, "Height", "ऊँचाई"), fixed: true },
    ],
  });

/**
 * @typedef {import("../shared/setupSheet.js").SetupState & {heightCm: number|null}} BjumpState heightCm: the
 *   athlete's measured height
 */

/** @param {BjumpState} s @param {string} lang @returns {import("../shared/setupSheet.js").SetupWords} */
export const bjumpSetupWords = (s, lang) => {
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
      ? L(lang, "Level the phone", "फ़ोन को सीधा करें")
      : has
        ? L(lang, "Ready", "तैयार")
        : L(lang, "Height missing", "ऊँचाई नहीं है"),
    good: has && !leans,
    a4: "",
    ground: "",
    problem: leans ? L(lang, "The phone is leaning. Level it on the stand.", "फ़ोन झुका है। इसे स्टैंड पर सीधा करें।") : "",
    rows: {
      bjView: L(
        lang,
        "Phone sideways on a stand, about 1 m high, 4 m away. Start and landing both in the picture.",
        "फ़ोन स्टैंड पर आड़ा, लगभग 1 मीटर ऊँचा, 4 मीटर दूर। शुरू और उतरने की जगह दोनों तस्वीर में।",
      ),
      bjHeight: has ? `${s.heightCm} cm` : L(lang, "Not measured", "नापी नहीं गई"),
    },
    need: [warn, tick].filter(Boolean).join("\n"),
    done: s.ready && !leans,
  };
};

/** @param {Document} doc @param {Omit<Parameters<typeof bindSetupSheet>[1], "words"|"rows">} o */
export const bindBjumpSetup = (doc, o) =>
  bindSetupSheet(doc, { ...o, words: bjumpSetupWords, rows: ["bjView", "bjHeight"] });
