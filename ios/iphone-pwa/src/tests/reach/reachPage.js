// Sit and reach: the drawing and the step titles of its page (src/tests/shared/attemptsPage.js).

import { L } from "../shared/testPage.js";
import { heroSvg, ground, phoneFlat, sight } from "../shared/heroParts.js";

/** The athlete sits with straight legs, feet against the box, and reaches forward along the tape on the floor. */
const FIGURE = `<path class="ln" d="M112 142H258V120M112 142L146 98L236 126"/><circle class="hd" cx="160" cy="84" r="12"/><path class="ln" d="M262 108V146"/><path class="ar" d="M214 98H258M248 91L259 98L248 105"/><path class="dm" d="M150 158H330M170 153v10M200 153v10M230 153v10M260 150v16M290 153v10M320 153v10"/>`;

/** @type {import("../shared/attemptsPage.js").PageOf} */
export const REACH_PAGE = {
  key: "sit_and_reach",
  title: ["Sit and reach", "बैठकर पहुँच"],
  steps: [["Put the phone on a stand, low, side-on", "फ़ोन को नीचे, बगल से रखें"], ["Lay the tape, mark the heels", "टेप बिछाएँ, एड़ियों के निशान बनाएँ"], ["Sit with straight legs, shoes off", "पैर सीधे, जूते उतारकर बैठें"], ["Reach forward and hold 2 seconds", "आगे पहुँचें, 2 सेकंड रुकें"], ["Record three attempts", "तीन प्रयास रिकॉर्ड करें"]],
  hero: (/** @type {string} */ lang) => heroSvg(L(lang, "Phone on a low stand, side-on to an athlete who sits with straight legs, feet against the box, and reaches forward along the floor tape", "नीचे स्टैंड पर फ़ोन, बगल से; एथलीट पैर सीधे करके बैठा है, पैर बॉक्स से लगे, और फ़र्श के टेप के साथ आगे पहुँचता है"),
    ground(146) + FIGURE + sight(195, 202, [[84, 160], [306, 168]]) + phoneFlat(195, 202, 24)),
};
