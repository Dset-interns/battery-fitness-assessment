// Sit and reach: the step titles of its page (src/tests/shared/attemptsPage.js); the drawing is in drawing.js.
import { reachDrawing } from "./drawing.js";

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
  hero: reachDrawing,
};
