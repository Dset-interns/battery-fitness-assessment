// Broad jump: the step titles of its page (src/tests/shared/attemptsPage.js); the drawing is in drawing.js.
import { broadDrawing } from "./drawing.js";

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
  hero: broadDrawing,
};
