// 4 x 10 m shuttle run: the drawing and the step titles of its page (src/tests/shared/attemptsPage.js).
import { distance, ground, heroSvg, laneLine, phoneFlat, runner, sight } from "../shared/heroParts.js";
import { L } from "../shared/testPage.js";

/** @type {import("../shared/attemptsPage.js").PageOf} */
export const SHUTTLE_PAGE = {
  key: "shuttle_run",
  title: ["Shuttle run, 4 × 10 m", "शटल रन, 4 × 10 मीटर"],
  steps: [
    ["Put the phone on a stand", "फ़ोन को स्टैंड पर रखें"],
    ["Mark two lines, 10 m apart", "10 मीटर दूर दो रेखाएँ बनाएँ"],
    ["One runner, still behind the line", "एक धावक, रेखा के पीछे स्थिर"],
    ["Run it four times, touch the lines", "चार बार दौड़ें, रेखाएँ छुएँ"],
    ["Record: always an estimate", "रिकॉर्ड करें: नतीजा हमेशा अनुमान"],
  ],
  hero: (/** @type {string} */ lang) =>
    heroSvg(
      L(
        lang,
        "Phone sideways on a stand beside the course, both lines in the picture, 10 metres apart, the runner goes there and back twice",
        "कोर्स के किनारे स्टैंड पर आड़ा फ़ोन, तस्वीर में 10 मीटर दूर दोनों रेखाएँ, धावक दो बार जाता और लौटता है",
      ),
      ground(140) +
        laneLine(86, 140, 172, -10) +
        laneLine(304, 140, 172, 10) +
        runner(150, 158) +
        distance(86, 304, 76, L(lang, "10 m", "10 मी")) +
        `<path class="ar" d="M212 112H282M275 106l7 6-7 6M282 130H212M219 124l-7 6 7 6"/>` +
        sight(195, 196, [
          [79, 160],
          [311, 160],
        ]) +
        phoneFlat(195, 196),
    ),
};
