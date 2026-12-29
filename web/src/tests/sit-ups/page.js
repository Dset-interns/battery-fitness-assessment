// Sit-ups: the drawing and the step titles of its page (src/tests/shared/attemptsPage.js). What each step says is
// the guide (src/tests/testGuides.js).
import { ground, heroSvg, phoneFlat, sight } from "../shared/heroParts.js";
import { L } from "../shared/testPage.js";

/**
 * The student on the back, knees bent, hands behind the neck; the partner kneels and holds the feet; the arrow
 * is the way up.
 */
const FIGURES = `<path class="ln" d="M122 144L188 146L226 104L250 146H264M122 144L104 122L96 140"/><circle class="hd" cx="103" cy="140" r="12"/>
<path class="ln" d="M300 100L312 132L282 147H318M302 108L262 140"/><circle class="hd" cx="296" cy="84" r="12"/><path class="ar" d="M112 108Q136 70 180 78M170 70L181 78L171 87"/>`;

/** @type {import("../shared/attemptsPage.js").PageOf} */
export const SITUPS_PAGE = {
  key: "sit_ups",
  title: ["Sit-ups", "सिट-अप"],
  steps: [
    ["Put the phone on a stand, side-on", "फ़ोन को बगल से स्टैंड पर रखें"],
    ["Measure the height first", "पहले ऊँचाई नापें"],
    ["Lie down, the partner holds the feet", "लेटें, साथी पैर पकड़े"],
    ["Record, then ready and go", "रिकॉर्ड करें, फिर तैयार और शुरू"],
    ["What does not count", "क्या नहीं गिना जाता"],
  ],
  hero: (/** @type {string} */ lang) =>
    heroSvg(
      L(
        lang,
        "Phone sideways on a low stand, side-on to a student lying on the back with bent knees and hands behind the neck; a partner holds the feet",
        "नीचे स्टैंड पर आड़ा फ़ोन, बगल से; विद्यार्थी पीठ के बल, घुटने मुड़े, हाथ गर्दन के पीछे; साथी पैर पकड़े हुए",
      ),
      ground(150) +
        FIGURES +
        sight(195, 200, [
          [84, 156],
          [326, 156],
        ]) +
        phoneFlat(195, 200, 26),
    ),
};
