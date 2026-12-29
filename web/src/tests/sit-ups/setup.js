// Sit-ups: the camera set-up screen (the shared one, src/tests/shared/setupSheet.js). Nothing is marked in the
// picture, so its rows are reminders only, and the live numbers (knees, heels) are folded under them.
import { ICON } from "../../ui/parts/kit.js";
import { bindSetupSheet, setupSheetHtml } from "../shared/setupSheet.js";

/** @param {string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);

const ROWS = Object.freeze(["suView", "suStart"]);

/** @param {string} lang */
export const situpsSetupHtml = lang =>
  setupSheetHtml(lang, null, {
    rows: [
      { id: "suView", icon: ICON.camera, title: L(lang, "Side view", "बगल से दृश्य"), fixed: true },
      { id: "suStart", icon: ICON.ground, title: L(lang, "Starting position", "शुरुआती स्थिति"), fixed: true },
    ],
    extra: `<details class="k-fold" id="liveNumbers"><summary>${L(lang, "Numbers", "संख्याएँ")}<span class="k-chev">${ICON.chevDown}</span></summary><div id="liveNumbersBody" class="num">-</div></details>`,
  });

/**
 * @param {import("../shared/setupSheet.js").SetupState} s
 * @param {string} lang
 * @returns {import("../shared/setupSheet.js").SetupWords}
 */
export const situpsSetupWords = (s, lang) => ({
  pill: s.ready ? L(lang, "Ready", "तैयार") : L(lang, "Set up the camera", "कैमरा सेट करें"),
  good: s.ready,
  a4: "",
  ground: "",
  problem: "",
  rows: {
    suView: L(lang, "Whole body, mat and partner's hands in the picture.", "पूरा शरीर, मैट और साथी के हाथ तस्वीर में।"),
    suStart: L(lang, "On the back, knees bent, hands behind the neck.", "पीठ के बल, घुटने मुड़े, हाथ गर्दन के पीछे।"),
  },
  need: s.declNeeded ? L(lang, "Before Done: tick both statements.", "हो गया से पहले: दोनों कथनों पर टिक करें।") : "",
  done: s.ready,
});

/** @param {Document} doc @param {Omit<Parameters<typeof bindSetupSheet>[1], "words"|"rows">} o */
export const bindSitupsSetup = (doc, o) => bindSetupSheet(doc, { ...o, words: situpsSetupWords, rows: [...ROWS] });
