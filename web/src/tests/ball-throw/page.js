// Ball throw: the step titles of its page (src/tests/shared/attemptsPage.js); the drawing is in drawing.js.
import { throwDrawing } from "./drawing.js";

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
  hero: throwDrawing,
};
