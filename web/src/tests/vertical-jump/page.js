// Vertical jump: the test page (the shared one, src/tests/shared/testPage.js, with the jump's drawing, steps and
// attempts). Pure: data in, HTML out. The steps say what the code asks for: the hold and the time to jump are its
// own numbers (src/tests/vertical-jump/guide.js).
import { esc } from "../../ui/parts/kit.js";
import { L, attemptsHtml, testPageHtml } from "../shared/testPage.js";
import { GUIDE_HOLD_MS, GUIDE_JUMP_WINDOW_MS } from "./guide.js";

/**
 * The drawing: the phone on a stand, the student side-on, once standing with an arm up under line 1 and once in
 * the air under line 2.
 * @param {string} lang
 */
const heroSvg =
  lang => `<svg class="hp2-svg" viewBox="0 0 390 236" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${esc(L(lang, "Phone on a stand, the student side-on with one arm straight up, then jumping; two lines mark the two reaches", "स्टैंड पर फ़ोन, बगल से खड़ा विद्यार्थी एक हाथ सीधा ऊपर, फिर कूदता हुआ; दो रेखाएँ दोनों पहुँच दिखाती हैं"))}">
<rect class="f" x="-800" y="196" width="2000" height="40"/><path class="st" d="M64 196V118M64 144L44 196M64 144L84 196"/><rect class="ph" x="54" y="84" width="20" height="34" rx="4"/>
<g transform="translate(206 196) scale(.68)"><path class="ln" d="M0 -156L-2 -84M-2 -84L0 -42L-4 0M-2 -84L3 -42L2 0M0 -136L9 -184L12 -222M0 -136L-6 -118L-4 -84"/><circle class="hd" cx="0" cy="-170" r="14"/></g>
<g transform="translate(300 170) scale(.68)"><path class="ln" d="M0 -156L-2 -84M-2 -84L4 -42L-6 -4M-2 -84L6 -44L0 -2M0 -136L9 -184L12 -222M0 -136L-6 -118L-4 -84"/><circle class="hd" cx="0" cy="-170" r="14"/></g>
<path class="vj-one" d="M180 43H352"/><path class="vj-mark" d="M274 17H352M340 41V21M335 26L340 20L345 26"/></svg>`;

const sec = (/** @type {number} */ ms) => String(Math.round(ms / 100) / 10);

/**
 * The steps of the page, each opening with its arrow; the last row is the tips.
 * @param {string} lang
 * @returns {import("../shared/testPage.js").Step[]}
 */
export function jumpSteps(lang) {
  const hold = sec(GUIDE_HOLD_MS);
  const win = sec(GUIDE_JUMP_WINDOW_MS);
  return [
    {
      title: L(lang, "Put the phone on a stand", "फ़ोन को स्टैंड पर रखें"),
      tips: false,
      detail: L(
        lang,
        "Upright, about 1 m high, 3 m from the student. Head to feet and the space above the raised hand must be in the picture.",
        "सीधा, लगभग 1 मीटर ऊँचा, विद्यार्थी से 3 मीटर दूर। सिर से पैर और उठे हाथ के ऊपर की जगह तस्वीर में दिखे।",
      ),
    },
    {
      title: L(lang, "Stand straight", "सीधे खड़े हों"),
      tips: false,
      detail: L(
        lang,
        "Side-on to the phone, on the jumping spot, arms down, still for a second. The size comes from the measured height.",
        "फ़ोन के बगल से, कूदने की जगह पर, हाथ नीचे, एक सेकंड स्थिर। आकार नापी हुई ऊँचाई से मिलता है।",
      ),
    },
    {
      title: L(lang, "Line 1: the reach", "रेखा 1: पहुँच"),
      tips: false,
      detail: L(
        lang,
        `Same spot, heels flat, one arm straight up. Hold still for ${hold} seconds.`,
        `उसी जगह, एड़ियाँ ज़मीन पर, एक हाथ सीधा ऊपर। ${hold} सेकंड स्थिर रहें।`,
      ),
    },
    {
      title: L(lang, "Line 2: the jump", "रेखा 2: कूद"),
      tips: false,
      detail: L(
        lang,
        `Within ${win} seconds, straight up from the same spot, the hand up until the landing. The score is the gap between the two lines.`,
        `${win} सेकंड के भीतर, उसी जगह से सीधा ऊपर, उतरने तक हाथ ऊपर। स्कोर = दोनों रेखाओं के बीच की दूरी।`,
      ),
    },
    {
      title: L(lang, "Tips for a good reading", "अच्छी रीडिंग के लिए सुझाव"),
      tips: true,
      detail: [
        L(
          lang,
          "Do the Height test first. Do not touch the phone while recording.",
          "पहले ऊँचाई टेस्ट करें। रिकॉर्डिंग के समय फ़ोन न छुएँ।",
        ),
        L(
          lang,
          "Heels off the floor during the reach, or a step before the jump: do it again.",
          "पहुँच के समय एड़ियाँ उठीं, या कूदने से पहले कदम चला: फिर से करें।",
        ),
      ].join("\n"),
    },
  ];
}

/**
 * @param {{lang: string, who: string, attempts: Parameters<typeof attemptsHtml>[0]}} d
 * @returns {string}
 */
export function jumpPageHtml(d) {
  const { lang, attempts: a } = d;
  return testPageHtml({
    key: "vertical_jump",
    lang,
    title: L(lang, "Vertical jump", "वर्टिकल जंप"),
    who: d.who,
    hero: heroSvg(lang),
    steps: jumpSteps(lang),
    latest: null,
    earlier: [],
    canRecord: a.canRecord,
    manual: null,
    extra: attemptsHtml(a),
    start: a.canRecord
      ? L(lang, `Start attempt ${a.used + 1}`, `प्रयास ${a.used + 1} शुरू करें`)
      : L(lang, "No attempt left", "कोई प्रयास शेष नहीं"),
  });
}
