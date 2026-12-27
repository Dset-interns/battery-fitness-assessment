// The camera set-up of sit and reach, built from the shared set-up screen (src/tests/shared/setupSheet.js): the scale on the wall, the mark of the tape on
// the heel line, and the assessor's check of the V position, which the camera cannot see. Page wiring only: nothing here measures.

import { kBtn, esc, ICON } from "../../ui/kit.js";
import { setupSheetHtml, bindSetupSheet } from "../shared/setupSheet.js";

/** @param {string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);

/** @param {string} lang @param {{heelLineCm: number, boxZeroCm: number}} d  the mark the handbook asks for, and the one in use */
export const reachSetupHtml = (lang, d) => setupSheetHtml(lang, null, {
  rows: [
    { id: "srView", icon: ICON.camera, title: L(lang, "Side view", "बगल से दृश्य"), fixed: true },
    { id: "btnCalTap", icon: ICON.ruler, title: L(lang, "Scale on the wall", "दीवार पर स्केल") },
  ],
  extra: `<label class="hs-line" for="inpBoxZero"><span>${L(lang, `Tape mark on the heel line (cm), ${d.heelLineCm} per the handbook`, `एड़ी रेखा पर टेप का निशान (cm), हैंडबुक में ${d.heelLineCm}`)}</span><input id="inpBoxZero" type="number" inputmode="decimal" step="0.5" value="${esc(String(d.boxZeroCm))}"></label>
<label class="chk"><input type="checkbox" id="chkSrSetup"><span>${L(lang, "I checked: the athlete sits in the V position, heels about 30 cm apart, shoes off, feet against the box. The camera cannot see this.", "मैंने जाँच लिया: खिलाड़ी V स्थिति में बैठा है, एड़ियाँ लगभग 30 cm दूर, जूते उतरे हुए, पैर बॉक्स से लगे हैं। कैमरा यह नहीं देख सकता।")}</span></label>
${kBtn(L(lang, "Check the scale (measure a known length)", "स्केल जाँचें (ज्ञात लंबाई नापें)"), "plain", { id: "btnCalCheck" })}`,
});

/** @typedef {import("../shared/setupSheet.js").SetupState & {rows: Record<string, boolean>, old: boolean, heightCm: number|null}} ReachState  old: a scale is saved but must be set again; heightCm: the athlete's saved height, used when no scale is set */

/** @param {ReachState} s @param {string} lang @returns {import("../shared/setupSheet.js").SetupWords} */
export const reachSetupWords = (s, lang) => {
  const set = !!s.rows.btnCalTap;
  const warn = set ? "" : s.old ? L(lang, "The scale is old or the phone moved: set it again, or the result is rated amber.", "स्केल पुराना है या फ़ोन हिला है: दोबारा तय करें, नहीं तो नतीजा एम्बर होगा।")
    : s.heightCm !== null ? L(lang, `No scale set. The athlete's saved height (${s.heightCm} cm) is used instead: less exact, so the result is amber at best.`, `स्केल तय नहीं है। खिलाड़ी की सहेजी ऊँचाई (${s.heightCm} cm) उपयोग हो रही है: कम सटीक, इसलिए नतीजा अधिकतम एम्बर।`)
      : L(lang, "No scale set. An estimate from the athlete's body is used: less exact, so the result is amber at best.", "स्केल तय नहीं है। खिलाड़ी के शरीर से अनुमान उपयोग हो रहा है: कम सटीक, इसलिए नतीजा अधिकतम एम्बर।");
  const tick = s.declNeeded ? L(lang, "Before Done: tick both statements.", "हो गया से पहले: दोनों कथनों पर टिक करें।") : "";
  return {
    pill: set ? L(lang, "The scale is set", "स्केल तय है") : L(lang, "Set the scale", "स्केल तय करें"), good: set, a4: "", ground: "", problem: "",
    rows: {
      srView: L(lang, "Both hands, knees, feet and the tape in the picture.", "दोनों हाथ, घुटने, पैर और टेप तस्वीर में।"),
      btnCalTap: set ? L(lang, "Set. Tap here to set it again.", "तय है। फिर से तय करने के लिए यहाँ टैप करें।") : L(lang, "Put an A4 sheet or a tape flat on the wall beside the athlete, then tap here.", "एथलीट के बगल में दीवार पर A4 शीट या टेप सपाट लगाएँ, फिर यहाँ टैप करें।"),
    },
    need: [warn, tick].filter(Boolean).join("\n"), done: s.ready,
  };
};

/** @param {Document} doc @param {Omit<Parameters<typeof bindSetupSheet>[1], "words"|"rows">} o */
export const bindReachSetup = (doc, o) => bindSetupSheet(doc, { ...o, words: reachSetupWords, rows: ["srView", "btnCalTap"] });
