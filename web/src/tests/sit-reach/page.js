// Sit and reach: the drawing and the step titles of its page (src/tests/shared/attemptsPage.js).
import { ground, heroSvg, phoneUp, sight } from "../shared/heroParts.js";
import { L } from "../shared/testPage.js";

/** The athlete sits with straight legs and reaches forward along the floor. */
const FIGURE = `<path class="ln" d="M112 142H258V120M112 142L146 98L236 126"/><circle class="hd" cx="160" cy="84" r="12"/><path class="ar" d="M214 98H258M248 91L259 98L248 105"/>`;

/** @type {import("../shared/attemptsPage.js").PageOf} */
export const REACH_PAGE = {
  key: "sit_and_reach",
  title: ["Sit and reach", "बैठकर पहुँच"],
  steps: [
    ["Put the phone on a stand in front of the feet, about 1 m high", "फ़ोन को पैरों के सामने स्टैंड पर लगभग 1 मीटर ऊँचा रखें"],
    ["Stand facing the phone where you will sit", "जहाँ बैठेंगे वहीं फ़ोन की ओर मुँह करके खड़े हों"],
    ["Sit with straight legs, shoes off", "पैर सीधे, जूते उतारकर बैठें"],
    ["Reach forward and hold 2 seconds", "आगे पहुँचें, 2 सेकंड रुकें"],
    ["Record three attempts", "तीन प्रयास रिकॉर्ड करें"],
  ],
  hero: (/** @type {string} */ lang) =>
    heroSvg(
      L(
        lang,
        "Phone on a stand in front of the feet of an athlete who sits facing it with straight legs and reaches forward along the floor",
        "पैरों के सामने स्टैंड पर फ़ोन; एथलीट उसकी ओर मुँह करके पैर सीधे करके बैठा है और फ़र्श पर आगे पहुँचता है",
      ),
      ground(146) +
        `<g transform="translate(-50 0)">${FIGURE}</g>` +
        sight(340, 74, [
          [96, 74],
          [204, 144],
        ]) +
        phoneUp(340, 74, 72),
    ),
};
