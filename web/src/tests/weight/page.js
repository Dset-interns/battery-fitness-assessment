// Weight: the one page of the test (no camera): type the number on the scale, a photo of the display if wanted.
// The shared typed-entry page (src/tests/shared/testPage.js) with Weight's drawing and words. Pure: data in, HTML
// out; the page's own hooks do the work (data-f2=val, inp-photo, savemanual, back).
import { ICON, esc, kRow } from "../../ui/parts/kit.js";
import { L, readingsHtml, typedPageHtml } from "../shared/testPage.js";

/** The drawing: a student standing barefoot in the middle of a scale. @param {string} lang */
const heroSvg =
  lang => `<svg class="hp2-svg" viewBox="0 0 390 236" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${L(lang, "A student standing barefoot in the middle of a scale", "मशीन के बीच में नंगे पैर खड़ा विद्यार्थी")}">
<rect class="f" x="-800" y="196" width="2000" height="40"/><rect class="ph" x="150" y="186" width="90" height="12" rx="4"/>
<circle class="hd" cx="195" cy="39" r="12"/><path class="ln" d="M195 51 L195 113 M195 113 L190 149 L189 185 M195 113 L200 149 L201 185 M195 68 L186 84 L183 114 M195 68 L204 84 L207 114"/></svg>`;

/** What to do, as on the page of every test. @param {string} lang */
const weightSteps = lang =>
  /** @type {Array<[string, string]>} */ ([
    [
      L(lang, "Put the scale on a hard floor", "मशीन सख़्त फ़र्श पर रखें"),
      L(lang, "The floor is flat and hard, no carpet.", "फ़र्श समतल और सख़्त हो, कालीन न हो।"),
    ],
    [
      L(lang, "Stand still in the middle", "बीच में स्थिर खड़े हों"),
      L(lang, "Barefoot, light clothes, looking ahead.", "नंगे पैर, हल्के कपड़े, सामने देखते हुए।"),
    ],
    [
      L(lang, "Type it to the nearest kg", "नज़दीकी किग्रा तक लिखें"),
      L(
        lang,
        "Read the display and type it above. Check it before you save. Saved to the nearest kg.",
        "डिस्प्ले पढ़ें और ऊपर लिखें। नज़दीकी किग्रा तक सहेजा जाता है। सहेजने से पहले मिला लें।",
      ),
    ],
  ]).map(([title, detail]) => ({ title, detail, tips: false }));

/**
 * The photo row: a tap opens the phone's camera; a tick and the picture once it is taken.
 * @param {string} lang @param {string|null|undefined} photoUrl  the photo just taken (a blob address of this page)
 */
const photoRow = (lang, photoUrl) =>
  `<label class="wt-photo" for="inp-photo">${kRow({
    icon: ICON.camera,
    title: L(lang, "Photo of the display", "डिस्प्ले की फोटो"),
    end: "tick",
    on: !!photoUrl,
    sub: photoUrl
      ? L(lang, "Taken. Tap to take it again.", "ले ली गई। दोबारा लेने के लिए टैप करें।")
      : L(lang, "Optional. Whole display, sharp, nobody in it.", "वैकल्पिक। पूरा डिस्प्ले, साफ़, कोई व्यक्ति नहीं।"),
  })}</label><input id="inp-photo" type="file" accept="image/*" capture="environment" hidden>${photoUrl ? `<img class="wt-img" src="${esc(photoUrl)}" alt="${L(lang, "The photo taken", "ली गई फोटो")}">` : ""}`;

/**
 * @param {{lang: string, who: string, val: string, photoUrl: string|null|undefined, latest: Parameters<typeof
 *   readingsHtml>[0]["latest"], earlier: import("../shared/testPage.js").Earlier[]}} d
 * @returns {string}
 */
export function weightPageHtml(d) {
  const { lang } = d;
  return typedPageHtml({
    lang,
    title: L(lang, "Weight", "वज़न"),
    who: d.who,
    field: L(lang, "Reading on the scale", "मशीन की रीडिंग"),
    aria: L(lang, "Weight in kg", "वज़न किग्रा में"),
    unit: "kg",
    placeholder: "0",
    val: d.val,
    hero: heroSvg(lang),
    steps: weightSteps(lang),
    extra: `<div class="k-card k-lines">${photoRow(lang, d.photoUrl)}</div>${readingsHtml(d)}`,
  });
}

/** What Save says when nothing usable was typed. @param {string} lang */
export const weightMissing = lang => L(lang, "Type the weight shown on the scale first", "पहले मशीन पर दिख रहा वज़न लिखें");
