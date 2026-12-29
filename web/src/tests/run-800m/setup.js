// 800 m run: what is set on the camera set-up screen (src/tests/shared/rowsSetup.js): the start and finish line,
// and the length of a lap.
import { ICON } from "../../ui/parts/kit.js";

/** The laps the timing knows, in metres, with their words. @type {ReadonlyArray<readonly [number, string, string]>} */
const LAPS = [
  [400, "2 laps of 400 m", "400 मी के 2 चक्कर"],
  [200, "4 laps of 200 m", "200 मी के 4 चक्कर"],
];

/** @type {import("../shared/rowsSetup.js").RowsOf} */
export const RUN800_SETUP = {
  rows: [
    {
      id: "btnSetStart",
      icon: ICON.line,
      title: ["Start and finish line", "शुरू और फ़िनिश रेखा"],
      todo: ["Tap here, then tap the line in the picture.", "यहाँ टैप करें, फिर तस्वीर में रेखा पर टैप करें।"],
      set: ["Set. Tap here to set it again.", "तय है। फिर से तय करने के लिए यहाँ टैप करें।"],
      tap: ["Tap the line in the picture", "तस्वीर में रेखा पर टैप करें"],
    },
  ],
  pill: ["Set the line", "रेखा तय करें"],
  pillOk: ["The line is set", "रेखा तय है"],
  need: ["Set the start and finish line first.", "पहले शुरुआती और फ़िनिश रेखा तय करें।"],
  extra: (lang, d) =>
    `<div class="hs-seg" id="lapSeg" role="group" aria-label="${lang === "hi" ? "चक्कर की लंबाई" : "Lap length"}">${LAPS.map(([m, en, hi]) => `<button type="button" data-lap="${m}" aria-pressed="${(d.lapM || 400) === m}">${lang === "hi" ? hi : en}</button>`).join("")}</div>`,
};
