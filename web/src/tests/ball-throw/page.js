// Ball throw: the drawing and the step titles of its page (src/tests/shared/attemptsPage.js).
import { distance, ground, heroSvg, laneLine, phoneFlat, sight } from "../shared/heroParts.js";
import { L } from "../shared/testPage.js";

/**
 * The athlete from behind the throw: heels at the line, leaning back, the ball just released over the head; the
 * dashed arrow is its flight.
 */
const FIGURE = `<path class="ln" d="M78 150L82 122L72 98M94 150L90 122L72 98M72 98L58 72L74 50"/><circle class="hd" cx="50" cy="60" r="9"/><circle class="pt" cx="92" cy="44" r="7"/><path class="ar" d="M106 40Q200 -6 300 140M288 134L300 141L303 127"/>`;

/** @type {import("../shared/attemptsPage.js").PageOf} */
export const THROW_PAGE = {
  key: "medicine_ball_throw",
  title: ["Ball throw", "गेंद थ्रो"],
  steps: [
    ["Phone on a stand, 10 m to the side", "फ़ोन स्टैंड पर, बगल में 10 मीटर दूर"],
    ["Back to the free side, stand still", "पीठ खाली जगह की ओर, स्थिर खड़े रहें"],
    ["At the high beep, throw over the head", "ऊँची बीप पर सिर के ऊपर से फेंकें"],
    ["Leave the ball where it lands", "गेंद को गिरने के बाद न छुएँ"],
    ["Record three attempts", "तीन प्रयास रिकॉर्ड करें"],
  ],
  hero: (/** @type {string} */ lang) =>
    heroSvg(
      L(
        lang,
        "Phone sideways on a stand at the side of the lane; the athlete stands with the back to the lane and throws the ball backward over the head",
        "लेन के किनारे स्टैंड पर आड़ा फ़ोन; एथलीट लेन की ओर पीठ करके गेंद सिर के ऊपर से पीछे फेंकता है",
      ),
      ground(150) +
        FIGURE +
        laneLine(100, 150, 172) +
        laneLine(300, 150, 172) +
        distance(100, 300, 184, L(lang, "score", "स्कोर"), 60) +
        sight(330, 200, [
          [60, 150],
          [308, 150],
        ]) +
        phoneFlat(330, 202, 26),
    ),
};
