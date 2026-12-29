// 30 m run: the drawing and the step titles of its page (src/tests/shared/attemptsPage.js).
import { distance, ground, heroSvg, laneLine, phoneFlat, runner, sight } from "../shared/heroParts.js";
import { L } from "../shared/testPage.js";

/** @type {import("../shared/attemptsPage.js").PageOf} */
export const SPRINT_PAGE = {
  key: "sprint_30m",
  title: ["30 m run", "30 मीटर दौड़"],
  steps: [
    ["Put the phone on a stand", "फ़ोन को स्टैंड पर रखें"],
    ["Mark two lines, 30 m apart", "30 मीटर दूर दो रेखाएँ बनाएँ"],
    ["One runner, still behind the line", "एक धावक, रेखा के पीछे स्थिर"],
    ["Record, then say ready, go", "रिकॉर्ड करें, फिर बोलें तैयार, शुरू"],
    ["Stop after the finish", "फ़िनिश के बाद रोकें"],
  ],
  hero: (/** @type {string} */ lang) =>
    heroSvg(
      L(
        lang,
        "Phone sideways on a stand beside the track, both lines in the picture, 30 metres apart, one runner between them",
        "ट्रैक के किनारे स्टैंड पर आड़ा फ़ोन, तस्वीर में 30 मीटर दूर दोनों रेखाएँ, बीच में एक धावक",
      ),
      ground(140) +
        laneLine(66, 140, 172, -12) +
        laneLine(324, 140, 172, 12) +
        runner(146, 158) +
        distance(66, 324, 76, L(lang, "30 m", "30 मी")) +
        sight(195, 196, [
          [58, 160],
          [332, 160],
        ]) +
        phoneFlat(195, 196),
    ),
};
