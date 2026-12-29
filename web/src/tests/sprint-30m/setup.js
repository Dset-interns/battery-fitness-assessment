// 30 m run: what is marked on the camera set-up screen (src/tests/shared/rowsSetup.js): the start line and the
// finish line.
import { ICON } from "../../ui/parts/kit.js";

/** @type {import("../shared/rowsSetup.js").RowsOf} */
export const SPRINT_SETUP = {
  rows: [
    {
      id: "btnSetStart",
      icon: ICON.line,
      title: ["Start line", "शुरुआती रेखा"],
      todo: ["Tap here, then tap the line in the picture.", "यहाँ टैप करें, फिर तस्वीर में रेखा पर टैप करें।"],
      set: ["Set. Tap here to set it again.", "तय है। फिर से तय करने के लिए यहाँ टैप करें।"],
      tap: ["Tap the start line in the picture", "तस्वीर में शुरुआती रेखा पर टैप करें"],
    },
    {
      id: "btnSetFinish",
      icon: ICON.flag,
      title: ["Finish line", "फ़िनिश रेखा"],
      todo: ["Tap here, then tap the line in the picture.", "यहाँ टैप करें, फिर तस्वीर में रेखा पर टैप करें।"],
      set: ["Set. Tap here to set it again.", "तय है। फिर से तय करने के लिए यहाँ टैप करें।"],
      tap: ["Tap the finish line in the picture", "तस्वीर में फ़िनिश रेखा पर टैप करें"],
    },
  ],
  pill: ["Set the two lines", "दोनों रेखाएँ तय करें"],
  pillOk: ["Both lines are set", "दोनों रेखाएँ तय हैं"],
  need: ["Set the start and finish lines first, 30 m apart.", "पहले शुरुआती और फ़िनिश रेखा तय करें, 30 मीटर दूर।"],
};
