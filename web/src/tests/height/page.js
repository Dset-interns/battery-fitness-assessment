// Height: the test page and the page to type a height by hand (the shared pages of src/tests/shared/testPage.js
// with Height's drawing and words). Owner decision 23 Dec 2026: one short instruction page, "enter by hand" near
// the top, no jargon, no nested cards, no info boxes.
import { esc as escHtml } from "../../ui/parts/kit.js";
import { L, testPageHtml, typedPageHtml } from "../shared/testPage.js";
/** @typedef {import("../shared/testPage.js").Lang} Lang */
/** @typedef {import("../shared/testPage.js").Earlier} Earlier */

/**
 * The setup drawing (side view): phone on a stand, 2.5 m, the wall with the A4 sheet, the student against it.
 * Its words are in aria-label.
 * @param {string} lang
 */
function heroSvg(lang) {
  return `<svg class="hp2-svg" viewBox="0 0 390 330" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${escHtml(
    L(
      lang,
      "Phone on a stand 2.5 m from the wall, an A4 sheet on the wall at waist height, the student standing with the back against the wall",
      "दीवार से 2.5 मीटर दूर स्टैंड पर फ़ोन, दीवार पर कमर की ऊँचाई पर A4 शीट, दीवार से सटकर खड़ा विद्यार्थी",
    ),
  )}">
<rect class="w" x="250" y="-400" width="800" height="690"/><line class="e" x1="250" y1="-400" x2="250" y2="290"/><rect class="f" x="-800" y="290" width="2000" height="40"/>
<rect class="a4" x="262" y="176" width="34" height="48" rx="2"/>
<circle class="hd" cx="330" cy="104" r="14"/><path class="ln" d="M330 118 L330 214 M330 214 L322 288 M330 214 L338 288 M330 134 L314 196 M330 134 L346 196"/>
<path class="st" d="M72 288 L72 210 M72 236 L52 288 M72 236 L92 288"/><rect class="ph" x="62" y="176" width="20" height="34" rx="4"/>
<path class="sl" d="M84 193 L262 160 M84 193 L262 288"/>
<path class="dm" d="M80 306 L322 306 M80 300 L80 312 M322 300 L322 312"/><rect class="lb" x="176" y="296" width="50" height="20" rx="10"/><text x="201" y="310" text-anchor="middle">2.5 m</text></svg>`;
}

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
    hero: heroSvg(lang),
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
