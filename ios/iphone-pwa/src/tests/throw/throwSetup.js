// Ball throw: what is set on the camera set-up screen (src/tests/shared/rowsSetup.js): the throw line, a marker on the tape, and how far the marker is.

import { ICON } from "../../ui/kit.js";

/** The marker distances to choose from, in metres (the same as before the new screen). */
const MARKS = [3, 4, 5, 6, 8, 10, 12, 15];

/** @type {import("../shared/rowsSetup.js").RowsOf} */
export const THROW_SETUP = {
  rows: [
    { id: "btnSetStart", icon: ICON.line, title: ["Throw line", "थ्रो रेखा"], todo: ["Tap here, then tap the line on the ground.", "यहाँ टैप करें, फिर ज़मीन पर रेखा पर टैप करें।"], set: ["Set. Tap here to set it again.", "तय है। फिर से तय करने के लिए यहाँ टैप करें।"], tap: ["Tap the throw line on the ground", "ज़मीन पर थ्रो रेखा पर टैप करें"] },
    { id: "btnSetFinish", icon: ICON.flag, title: ["Marker", "मार्कर"], todo: ["Tap here, then tap the marker on the tape.", "यहाँ टैप करें, फिर टेप पर मार्कर पर टैप करें।"], set: ["Set. Tap here to set it again.", "तय है। फिर से तय करने के लिए यहाँ टैप करें।"], tap: ["Tap the marker on the ground", "ज़मीन पर मार्कर पर टैप करें"] },
  ],
  pill: ["Set the line and the marker", "रेखा और मार्कर तय करें"], pillOk: ["Line and marker are set", "रेखा और मार्कर तय हैं"],
  need: ["Set the throw line and the marker first.", "पहले थ्रो रेखा और मार्कर तय करें।"],
  extra: (lang, d) => `<label class="hs-line" for="markSel"><span>${lang === "hi" ? "थ्रो रेखा से मार्कर की दूरी" : "Distance from the throw line to the marker"}</span><select id="markSel">${MARKS.map(m => `<option value="${m}" ${(d.refM || 5) === m ? "selected" : ""}>${m} m</option>`).join("")}</select></label>`,
};
