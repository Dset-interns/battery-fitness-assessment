// Broad jump: the drawing and the step titles of its page (src/tests/shared/attemptsPage.js).
import { distance, ground, heroSvg, laneLine, phoneFlat, sight } from "../shared/heroParts.js";
import { L } from "../shared/testPage.js";

/** The athlete in the air between the two lines the app draws, arms forward, knees drawn up. */
const FIGURE = `<path class="ln" d="M186 112L170 84L192 58M170 84L196 100L190 124L206 126M188 64L216 60"/><circle class="hd" cx="200" cy="46" r="10"/><path class="ar" d="M104 122Q180 22 280 128M268 126L281 129L281 116"/>`;

/** @type {import("../shared/attemptsPage.js").PageOf} */
export const BJUMP_PAGE = {
  key: "broad_jump",
  title: ["Broad jump", "लंबी कूद"],
  steps: [
    ["Put the phone on a stand, 1 m high", "फ़ोन को 1 मीटर ऊँचे स्टैंड पर रखें"],
    ["Measure the height first", "पहले ऊँचाई नापें"],
    ["Stand still side-on", "बगल से स्थिर खड़े हों"],
    ["Jump and stay there", "कूदें और वहीं रुकें"],
    ["Record three attempts", "तीन प्रयास रिकॉर्ड करें"],
  ],
  hero: (/** @type {string} */ lang) =>
    heroSvg(
      L(
        lang,
        "Phone sideways on a stand, looking straight across the lane; the athlete jumps with both feet, one line at the toes and one at the heels show the distance",
        "स्टैंड पर आड़ा फ़ोन, लेन के आर-पार; एथलीट दोनों पैरों से कूदता है, पंजों पर और एड़ियों पर एक-एक रेखा दूरी दिखाती है",
      ),
      ground(148) +
        FIGURE +
        laneLine(104, 148, 168) +
        laneLine(284, 148, 168) +
        distance(104, 284, 180, L(lang, "result", "नतीजा"), 56) +
        sight(195, 206, [
          [60, 156],
          [330, 156],
        ]) +
        phoneFlat(195, 208, 20),
    ),
};
