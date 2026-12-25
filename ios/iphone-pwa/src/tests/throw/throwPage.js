// Ball throw: the drawing and the step titles of its page (src/tests/shared/attemptsPage.js).

import { L } from "../shared/testPage.js";
import { heroSvg, ground, phoneFlat, sight, distance, laneLine } from "../shared/heroParts.js";

/** The athlete from behind the throw: heels at the line, leaning back, the ball just released over the head; the dashed arrow is its flight. */
const FIGURE = `<path class="ln" d="M78 150L82 122L72 98M94 150L90 122L72 98M72 98L58 72L74 50"/><circle class="hd" cx="50" cy="60" r="9"/><circle class="pt" cx="92" cy="44" r="7"/><path class="ar" d="M106 40Q200 -6 300 140M288 134L300 141L303 127"/>`;

/** @type {import("../shared/attemptsPage.js").PageOf} */
export const THROW_PAGE = {
  key: "medicine_ball_throw",
  title: ["Ball throw", "गेंद थ्रो"],
  steps: [["Put the phone on a stand, far back", "फ़ोन को स्टैंड पर, दूर रखें"], ["Lay the tape, place a marker", "टेप बिछाएँ, मार्कर रखें"], ["Heels at the line, back to the throw", "एड़ियाँ रेखा पर, पीठ थ्रो की ओर"], ["Swing and throw over the head", "झुलाकर सिर के ऊपर से फेंकें"], ["Record three attempts", "तीन प्रयास रिकॉर्ड करें"]],
  hero: (/** @type {string} */ lang) => heroSvg(L(lang, "Phone sideways on a stand at the side of the lane; the athlete stands with the heels at the line and throws the ball backward over the head", "लेन के किनारे स्टैंड पर आड़ा फ़ोन; एथलीट एड़ियाँ रेखा पर रखकर गेंद सिर के ऊपर से पीछे फेंकता है"),
    ground(150) + FIGURE + laneLine(100, 150, 172) + laneLine(232, 150, 172) + distance(100, 232, 184, L(lang, "marker", "मार्कर"), 60) + sight(330, 200, [[104, 160], [306, 150]]) + phoneFlat(330, 202, 26)),
};
