// 4 x 10 m shuttle run: what is marked on the camera set-up screen (src/tests/shared/rowsSetup.js): the start line
// and the far line.
import { ICON } from "../../ui/parts/kit.js";

/** @type {import("../shared/rowsSetup.js").RowsOf} */
export const SHUTTLE_SETUP = {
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
      title: ["Far line", "दूर की रेखा"],
      todo: ["Tap here, then tap the line in the picture.", "यहाँ टैप करें, फिर तस्वीर में रेखा पर टैप करें।"],
      set: ["Set. Tap here to set it again.", "तय है। फिर से तय करने के लिए यहाँ टैप करें।"],
      tap: ["Tap the far line in the picture", "तस्वीर में दूर की रेखा पर टैप करें"],
    },
  ],
  pill: ["Set the two lines", "दोनों रेखाएँ तय करें"],
  pillOk: ["Both lines are set", "दोनों रेखाएँ तय हैं"],
  need: ["Set the start line and the far line first, 10 m apart.", "पहले शुरुआती रेखा और दूर की रेखा तय करें, 10 मीटर दूर।"],
};
