// Height: the test page and the page to type a height by hand (the shared pages of src/tests/shared/testPage.js
// with Height's drawing and words). Owner decision 23 Dec 2026: one short instruction page, "enter by hand" near
// the top, no jargon, no nested cards, no info boxes.
import { heightDrawing } from "./drawing.js";
import { L, testPageHtml, typedPageHtml } from "../shared/testPage.js";
/** @typedef {import("../shared/testPage.js").Lang} Lang */
/** @typedef {import("../shared/testPage.js").Earlier} Earlier */

/**
 * The Height test page.
 * @param {{lang: Lang|string, who: string, steps: Array<{title: string, detail: string, tips: boolean}>,
 *   latest: import("../shared/testPage.js").Latest|null, earlier: Earlier[], canRecord: boolean, canManual: boolean}} d
 * @returns {string}
 */
export function heightPageHtml(d) {
  const { lang, who, steps, latest, earlier, canRecord } = d;
  return testPageHtml({
    key: "height",
    lang,
    title: L(lang, "Height", "ऊँचाई"),
    who,
    hero: heightDrawing(lang),
    steps,
    latest,
    earlier,
    canRecord,
    manual: d.canManual ? L(lang, "Enter height", "ऊँचाई दर्ज करें") : null,
  });
}

/**
 * The page to type a height measured by hand (stadiometer, or a tape on the wall). Saved as entered by hand.
 * @param {{lang: Lang|string, who: string, val: string}} d
 * @returns {string}
 */
export function heightManualHtml(d) {
  const { lang } = d;
  return typedPageHtml({
    lang,
    title: L(lang, "Enter height", "ऊँचाई दर्ज करें"),
    who: d.who,
    field: L(lang, "Height", "ऊँचाई"),
    aria: L(lang, "Height in cm", "ऊँचाई सेमी में"),
    unit: "cm",
    placeholder: "0.0",
    val: d.val,
    hints: [
      L(
        lang,
        "Barefoot, heels, hips and back against a stadiometer or a tape on the wall.",
        "नंगे पैर, एड़ियाँ, कूल्हे और पीठ स्टैडियोमीटर या दीवार पर लगे टेप से सटी हों।",
      ),
      L(lang, "Read it to the nearest 0.1 cm.", "0.1 सेमी तक पढ़ें।"),
      L(lang, "It is saved as entered by hand.", "यह हाथ से दर्ज के रूप में सहेजा जाता है।"),
    ],
  });
}
