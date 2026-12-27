// The camera set-up of the broad jump, built from the shared set-up screen (src/tests/shared/setupSheet.js): the take-off line and the ground line, which
// are dragged in the picture, and what gives the scale: the athlete's measured height, or an A4 sheet in the lane. Page wiring only: nothing here measures.

import { kBtn, ICON } from "../../ui/kit.js";
import { setupSheetHtml, bindSetupSheet } from "../shared/setupSheet.js";

/** @param {string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);

/** @param {string} lang @param {"height"|"a4"} mode  what gives the scale now */
export const bjumpSetupHtml = (lang, mode) => setupSheetHtml(lang, null, {
  rows: [
    { id: "bjLines", icon: ICON.line, title: L(lang, "Take-off line and ground line", "टेक-ऑफ़ रेखा और ज़मीन की रेखा") },
    { id: "btnCalTap", icon: ICON.sheet, title: L(lang, "A4 sheet", "A4 शीट"), attrs: { "data-bjsh": "a4" } },
  ],
  tool: kBtn(L(lang, "Reset", "रीसेट"), "plain", { id: "btnSprintReset", "aria-label": L(lang, "Reset lines", "रेखाएँ रीसेट") }),
  extra: `<span id="bjScaleSum"></span><div class="hs-seg" id="bjScaleSeg" role="group" aria-label="${L(lang, "Scale from", "स्केल किससे")}">${[["height", L(lang, "Athlete's height", "एथलीट की ऊँचाई")], ["a4", L(lang, "A4 sheet", "A4 शीट")]].map(([v, w]) => `<button type="button" data-bjs="${v}" aria-pressed="${mode === v}">${w}</button>`).join("")}</div>
<span id="bjScaleLong" role="status"></span><div data-bjsh="a4">${kBtn(L(lang, "Check the scale (measure a known length)", "स्केल जाँचें (ज्ञात लंबाई नापें)"), "plain", { id: "btnCalCheck" })}</div>`,
});

/** @typedef {import("../shared/setupSheet.js").SetupState & {rows: Record<string, boolean>, dragging: boolean, moved: boolean}} BjumpState  dragging: the lines are being put in place; moved: the picture is not the one the line was set on */

/** @param {BjumpState} s @param {string} lang @returns {import("../shared/setupSheet.js").SetupWords} */
export const bjumpSetupWords = (s, lang) => {
  const set = !!s.rows.bjLines;
  const warn = !set ? L(lang, "Take-off line not set: the distance is read from the athlete's toe and the result is amber.", "टेक-ऑफ़ रेखा तय नहीं है: दूरी एथलीट के पंजे से पढ़ी जाएगी और नतीजा पीला होगा।")
    : s.moved ? L(lang, "The phone moved since the line was set (or the picture cannot be compared): set the line again, or the result is amber.", "रेखा तय करने के बाद फ़ोन हिला (या तस्वीर की तुलना नहीं हो सकती): रेखा दोबारा तय करें, नहीं तो नतीजा पीला होगा।") : "";
  const tick = s.declNeeded ? L(lang, "Before Done: tick both statements.", "हो गया से पहले: दोनों कथनों पर टिक करें।") : "";
  return {
    pill: s.dragging ? L(lang, "Drag both lines, then go back", "दोनों रेखाएँ खींचें, फिर वापस जाएँ") : set && !s.moved ? L(lang, "Take-off line set", "टेक-ऑफ़ रेखा तय है") : L(lang, "Set the take-off line", "टेक-ऑफ़ रेखा तय करें"),
    good: set && !s.moved && !s.dragging, a4: "", ground: "", problem: "",
    rows: {
      bjLines: set ? L(lang, "Set. Tap here to move them.", "तय है। हिलाने के लिए यहाँ टैप करें।") : L(lang, "Tap here, then drag them: one onto the tape, one to the heels.", "यहाँ टैप करें, फिर खींचें: एक टेप पर, एक एड़ियों तक।"),
      btnCalTap: s.rows.btnCalTap ? L(lang, "Found. Tap here to adjust it.", "मिल गई। ठीक करने के लिए यहाँ टैप करें।") : L(lang, "Stand it in the lane by the line, facing the camera. Tap to mark it by hand.", "इसे लेन में रेखा के पास, कैमरे की ओर खड़ा करें। हाथ से चिह्नित करने के लिए टैप करें।"),
    },
    need: [warn, tick].filter(Boolean).join("\n"), done: s.ready,
  };
};

/** @param {Document} doc @param {Omit<Parameters<typeof bindSetupSheet>[1], "words"|"rows">} o */
export const bindBjumpSetup = (doc, o) => bindSetupSheet(doc, { ...o, words: bjumpSetupWords, rows: ["bjLines", "btnCalTap"] });
