// The screen shown from the end of a recording until its result is on the screen (reading it again, saving,
// signing): a ruler whose marks rise and fall in a slow wave, a line of words, and how far it is. The movement is
// CSS only (transform), so it stays smooth while the phone is busy measuring. Pure: words in, HTML out; the page
// moves the percentage. Styles: src/ui/parts/kit.js (.bz-*).
import { L } from "../../tests/shared/testPage.js";

/** Marks of the ruler; every fifth is long. Layout only. */
export const BUSY_MARKS = 31;

/** What is being done now. @param {string} lang @param {"measure"|"save"} step */
export const busyWords = (lang, step) =>
  step === "measure"
    ? L(lang, "We are measuring your recording a second time.", "हम आपकी रिकॉर्डिंग को दूसरी बार माप रहे हैं।")
    : L(lang, "We are saving your result.", "हम आपका नतीजा सहेज रहे हैं।");

/** @param {string} lang @returns {string} */
export function busyHtml(lang) {
  const marks = Array.from(
    { length: BUSY_MARKS },
    (_, i) => `<i${i % 5 ? "" : ' class="l"'} style="animation-delay:${(-2.6 + i * 0.085).toFixed(2)}s"></i>`,
  ).join("");
  return `<div class="bz-in" role="status"><div class="bz-rule" aria-hidden="true">${marks}</div>
<h2>${L(lang, "Hold on a moment", "एक पल रुकिए")}</h2><p id="jgBusyWhat">${busyWords(lang, "save")}</p>
<div class="bz-far" id="jgBusyFar"><div class="bz-bar" aria-hidden="true"><b id="jgBusyBar"></b></div><small id="jgBusyN">0 %</small></div></div>`;
}
