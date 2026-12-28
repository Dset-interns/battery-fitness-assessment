// Weight: the one page of the test (no camera): type the number on the scale, a photo of the display if wanted. The shared typed-entry page
// (src/tests/shared/testPage.js) with Weight's drawing and words. Pure: data in, HTML out; the page's own hooks do the work (data-f2=val, inp-photo, savemanual, back).

import { ICON, kRow, esc } from "../../ui/kit.js";
import { L, typedPageHtml, readingsHtml } from "../shared/testPage.js";

/** The drawing: a student standing barefoot in the middle of a scale. @param {string} lang */
const heroSvg = lang => `<svg class="hp2-svg" viewBox="0 0 390 236" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${L(lang, "A student standing barefoot in the middle of a scale", "मशीन के बीच में नंगे पैर खड़ा विद्यार्थी")}">
<rect class="f" x="-800" y="196" width="2000" height="40"/><rect class="ph" x="150" y="186" width="90" height="12" rx="4"/>
<circle class="hd" cx="195" cy="39" r="12"/><path class="ln" d="M195 51 L195 113 M195 113 L190 149 L189 185 M195 113 L200 149 L201 185 M195 68 L186 84 L183 114 M195 68 L204 84 L207 114"/></svg>`;

/**
 * The photo row: a tap opens the phone's camera; a tick and the picture once it is taken.
 * @param {string} lang @param {string|null|undefined} photoUrl  the photo just taken (a blob address of this page)
 */
const photoRow = (lang, photoUrl) => `<label class="wt-photo" for="inp-photo">${kRow({
  icon: ICON.camera, title: L(lang, "Photo of the display", "डिस्प्ले की फोटो"), end: "tick", on: !!photoUrl,
  sub: photoUrl ? L(lang, "Taken. Tap to take it again.", "ले ली गई। दोबारा लेने के लिए टैप करें।") : L(lang, "Optional. Whole display, sharp, nobody in it.", "वैकल्पिक। पूरा डिस्प्ले, साफ़, कोई व्यक्ति नहीं।"),
})}</label><input id="inp-photo" type="file" accept="image/*" capture="environment" hidden>${photoUrl ? `<img class="wt-img" src="${esc(photoUrl)}" alt="${L(lang, "The photo taken", "ली गई फोटो")}">` : ""}`;

/**
 * @param {{lang: string, who: string, val: string, photoUrl: string|null|undefined, latest: Parameters<typeof readingsHtml>[0]["latest"], earlier: import("../shared/testPage.js").Earlier[]}} d
 * @returns {string}
 */
export function weightPageHtml(d) {
  const { lang } = d;
  return typedPageHtml({ lang, title: L(lang, "Weight", "वज़न"), who: d.who, field: L(lang, "Reading on the scale", "मशीन की रीडिंग"), aria: L(lang, "Weight in kg", "वज़न किग्रा में"), unit: "kg", placeholder: "0", val: d.val, hero: heroSvg(lang),
    hints: [
      L(lang, "Scale on a flat, hard floor.", "मशीन समतल, सख़्त फ़र्श पर हो।"),
      L(lang, "Barefoot, light clothes, standing still in the middle.", "नंगे पैर, हल्के कपड़े, बीच में स्थिर खड़े हों।"),
      L(lang, "Saved to the nearest kg.", "नज़दीकी किग्रा तक सहेजा जाता है।"),
    ],
    extra: photoRow(lang, d.photoUrl) + readingsHtml(d) });
}

/** What Save says when nothing usable was typed. @param {string} lang */
export const weightMissing = lang => L(lang, "Type the weight shown on the scale first", "पहले मशीन पर दिख रहा वज़न लिखें");

export const WEIGHT_CSS = `
.wt-photo{display:block;cursor:pointer;border-top:1px solid var(--k-line);border-bottom:1px solid var(--k-line)}
.wt-img{width:100%;max-height:180px;object-fit:contain;border-radius:var(--r-3);background:var(--k-chip)}
`;
