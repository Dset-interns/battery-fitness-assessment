// 800 m run: the drawing and the step titles of its page (src/tests/shared/attemptsPage.js).
import { ground, heroSvg, laneLine, phoneFlat, runner, sight } from "../shared/heroParts.js";
import { L } from "../shared/testPage.js";

/** @type {import("../shared/attemptsPage.js").PageOf} */
export const RUN800_PAGE = {
  key: "endurance_run",
  title: ["800 m run", "800 मीटर दौड़"],
  steps: [
    ["Put the phone on a stand", "फ़ोन को स्टैंड पर रखें"],
    ["Set the line and the lap length", "रेखा और चक्कर की लंबाई तय करें"],
    ["One runner, still behind the line", "एक धावक, रेखा के पीछे स्थिर"],
    ["Record, then give the start signal", "रिकॉर्ड करें, फिर शुरू का संकेत दें"],
  ],
  hero: (/** @type {string} */ lang) =>
    heroSvg(
      L(
        lang,
        "Phone sideways on a stand beside the track, the start and finish line in the picture, one runner on the lap",
        "ट्रैक के किनारे स्टैंड पर आड़ा फ़ोन, तस्वीर में शुरू और फ़िनिश रेखा, चक्कर पर एक धावक",
      ),
      ground(100) +
        `<path class="tr" d="M120 112H270A28 28 0 0 1 270 168H120A28 28 0 0 1 120 112Z"/>` +
        laneLine(195, 158, 178) +
        runner(150, 168, 0.36) +
        sight(195, 202, [[195, 180]]) +
        phoneFlat(195, 204, 28),
    ),
};
