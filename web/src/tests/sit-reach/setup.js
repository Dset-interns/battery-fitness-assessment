// The camera set-up of sit and reach, built from the shared set-up screen (src/tests/shared/setupSheet.js): where
// the phone stands, the athlete's height (it gives the size, no tape and no sheet) and the assessor's word that
// the shoes are off and the knees are watched. Page wiring only: nothing here measures.
import { ICON } from "../../ui/parts/kit.js";
import { bindSetupSheet, setupSheetHtml } from "../shared/setupSheet.js";

/** @param {string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);

/** @param {string} lang */
export const reachSetupHtml = lang =>
  setupSheetHtml(lang, null, {
    rows: [
      { id: "srView", icon: ICON.camera, title: L(lang, "Phone in front of the feet", "फ़ोन पैरों के सामने"), fixed: true },
      { id: "srHeight", icon: ICON.ruler, title: L(lang, "Height", "ऊँचाई"), fixed: true },
    ],
    extra: `<label class="chk"><input type="checkbox" id="chkSrSetup"><span>${L(lang, "Shoes are off, and I will watch that the knees stay straight.", "जूते उतरे हैं, और मैं देखूँगा/देखूँगी कि घुटने सीधे रहें।")}</span></label>`,
  });

/**
 * @typedef {import("../shared/setupSheet.js").SetupState & {rows: Record<string, boolean>, heightCm:
 *   number|null}} ReachState heightCm: the athlete's measured height
 */

/** @param {ReachState} s @param {string} lang @returns {import("../shared/setupSheet.js").SetupWords} */
export const reachSetupWords = (s, lang) => {
  const has = s.heightCm !== null;
  const warn = has
    ? ""
    : L(
        lang,
        "The height is not measured yet: the result is amber at best. Do the Height test first.",
        "ऊँचाई अभी नापी नहीं गई: नतीजा अधिकतम एम्बर होगा। पहले ऊँचाई टेस्ट करें।",
      );
  const tick = s.declNeeded ? L(lang, "Before Done: tick both statements.", "हो गया से पहले: दोनों कथनों पर टिक करें।") : "";
  return {
    pill: has ? L(lang, "Ready", "तैयार") : L(lang, "Height missing", "ऊँचाई नहीं है"),
    good: has,
    a4: "",
    ground: "",
    problem: "",
    rows: {
      srView: L(
        lang,
        "Facing the soles, firmly on a stand, about 1 m high, 2.5 m away.",
        "तलवों की ओर, स्टैंड पर पक्का, लगभग 1 मीटर ऊँचा, 2.5 मीटर दूर।",
      ),
      srHeight: has ? `${s.heightCm} cm` : L(lang, "Not measured", "नापी नहीं गई"),
    },
    need: [warn, tick].filter(Boolean).join("\n"),
    done: s.ready,
  };
};

/** @param {Document} doc @param {Omit<Parameters<typeof bindSetupSheet>[1], "words"|"rows">} o */
export const bindReachSetup = (doc, o) =>
  bindSetupSheet(doc, { ...o, words: reachSetupWords, rows: ["srView", "srHeight"] });
