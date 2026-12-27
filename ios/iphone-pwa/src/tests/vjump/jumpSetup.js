// Vertical jump: the camera set-up screen (the shared one, src/tests/shared/setupSheet.js) with the room above the hand as its second row.
// A jump may be recorded without the A4 sheet, as before: the result is then an estimate at best, so Done asks once before it goes on.

import { ICON } from "../../ui/kit.js";
import { setupSheetHtml, bindSetupSheet } from "../shared/setupSheet.js";

/** @param {string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);

/** @param {string} lang */
export const jumpSetupHtml = lang => setupSheetHtml(lang, { icon: ICON.ruler, title: L(lang, "Room to jump", "कूदने की जगह"), fixed: true });

/**
 * @param {import("../shared/setupSheet.js").SetupState & {asked?: boolean}} s  asked: Done was pressed once without a sheet
 * @param {string} lang
 * @returns {import("../shared/setupSheet.js").SetupWords}
 */
export function jumpSetupWords(s, lang) {
  const found = s.a4 === "found", tick = s.declNeeded ? L(lang, "Before Done: tick both statements.", "हो गया से पहले: दोनों कथनों पर टिक करें।") : "";
  const noSheet = found ? "" : s.asked ? L(lang, "Tap Done again to go on without the sheet. The result will be an estimate.", "बिना शीट के आगे बढ़ने के लिए फिर हो गया दबाएँ। नतीजा अनुमान होगा।") : "";
  return {
    pill: found ? L(lang, "A4 sheet found", "A4 शीट मिल गई") : s.a4 === "lost" ? L(lang, "A4 sheet not in view", "A4 शीट नहीं दिख रही") : L(lang, "Finding the A4 sheet", "A4 शीट खोज रहे हैं"),
    a4: found ? L(lang, "Found. Tap here to fix it by hand.", "मिल गई। हाथ से ठीक करने के लिए यहाँ टैप करें।")
      : L(lang, "Flat on the wall, whole sheet in view. Tap here to mark it by hand.", "दीवार पर सपाट, पूरी शीट दिखे। हाथ से चिह्नित करने के लिए यहाँ टैप करें।"),
    ground: L(lang, "Leave space above the raised hand.", "उठे हुए हाथ के ऊपर जगह छोड़ें।"),
    problem: "", need: [tick, noSheet].filter(Boolean).join("\n"), done: s.ready,
  };
}

/**
 * Wires the overlay with the jump's words.
 * @param {Document} doc
 * @param {Omit<Parameters<typeof bindSetupSheet>[1], "words">} o
 */
export const bindJumpSetup = (doc, o) => bindSetupSheet(doc, { ...o, words: jumpSetupWords });
