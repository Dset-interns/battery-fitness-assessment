// Height: the short words shown live on the camera while the athlete stands (one line, said the way a PE teacher
// would say it). The longer sentence for each check is the reason text in src/scoring/reasons.js, so a stored result
// and the live screen use the same words. Plain text only: no emoji, no capitals for shouting, no brackets. Pure
// data and one lookup.

/** @typedef {"en"|"hi"} Lang */

/** Short live cue for each check that stops a reading, in English and Hindi. */
export const HEIGHT_CUES = Object.freeze({
  GATE_A4_MARKER: ["Set the A4 sheet first", "पहले A4 शीट सेट करें"],
  GATE_STEP_INTO_VIEW_BODY: ["Show the whole body, head to heels", "सिर से एड़ी तक पूरा शरीर दिखाएँ"],
  GATE_FACE_CAMERA: ["Face the camera", "कैमरे की ओर मुँह करें"],
  GATE_NOT_UPRIGHT: ["Stand up straight", "सीधे खड़े हों"],
  GATE_HEAD_CUT_OFF: ["Head is out of the picture", "सिर तस्वीर से बाहर है"],
  GATE_HOLD_STILL: ["Stand still", "स्थिर खड़े रहें"],
  GATE_LOOK_AHEAD: ["Look straight ahead, chin level", "सीधे सामने देखें, ठुड्डी सीधी रखें"],
  GATE_FEET_BLOCKED: ["Feet are hidden", "पैर छिपे हुए हैं"],
  GATE_FEET_CUT_OFF: ["Feet are out of the picture", "पैर तस्वीर से बाहर हैं"],
  TOO_FAR: ["Move the phone closer", "फ़ोन पास रखें"],
  GATE_LEANING: ["Stand straight, weight on both feet", "सीधे खड़े हों, दोनों पैरों पर वज़न"],
  MEASURING: ["Measuring, stand still", "माप रहे हैं, स्थिर रहें"],
});

/**
 * The short cue for a check, in the language asked for (English when the code is unknown).
 * @param {string} code
 * @param {Lang|string} lang
 * @returns {string}
 */
export function heightCue(code, lang) {
  const c = /** @type {Record<string, readonly string[]>} */ (HEIGHT_CUES)[code];
  if (!c) return lang === "hi" ? "स्थिर खड़े रहें" : "Stand still";
  return lang === "hi" ? c[1] : c[0];
}

/**
 * The Height page's steps: a short action (shown) and one plain sentence (opened with the step's arrow). {sec}
 * is the stand-still time from the protocol (src/protocol/limits.js HOLD_REQUIRED.height.sec). The last entry
 * is the tips row; its detail is one tip per line. Owner decision 23 Dec 2026: the assessor is never asked to
 * "calibrate": the camera finds the A4 sheet by itself.
 */
export const HEIGHT_STEPS = Object.freeze({
  en: [
    ["Put the phone on a stand", "2.5 m from the wall, at waist height, facing the wall straight on. Do not hold it."],
    ["Stick an A4 sheet on the wall", "At waist height, next to where the student will stand."],
    [
      "Student touches the wall with the A4",
      "Barefoot, hair pressed flat. Heels, hips, back and head touching the same wall the A4 sheet is on. Standing 4 cm in front of it adds about 3 cm to the height.",
    ],
    [
      "Press Start, then the red button",
      "The camera finds the A4 sheet by itself. The student looks straight ahead, chin level, and stands still for {sec} seconds.",
    ],
    [
      "Tips for a good reading",
      "No cap or bun. Press loose hair flat: the height is read to the top of the hair.\nHair off the ears.\nNobody else in the picture.\nNo bright window or light behind the student.\nThe whole body, head to heels, must be seen.\nDo not move the phone after the A4 sheet is found.",
    ],
  ],
  hi: [
    ["फ़ोन को स्टैंड पर रखें", "दीवार से 2.5 मीटर दूर, कमर की ऊँचाई पर, दीवार के ठीक सामने। हाथ में न पकड़ें।"],
    ["दीवार पर A4 शीट चिपकाएँ", "कमर की ऊँचाई पर, जहाँ विद्यार्थी खड़ा होगा उसके बगल में।"],
    [
      "विद्यार्थी A4 वाली दीवार से सटकर खड़ा हो",
      "नंगे पैर, बाल दबे हुए। एड़ियाँ, कूल्हे, पीठ और सिर उसी दीवार को छुएँ जिस पर A4 शीट है। 4 सेमी आगे खड़े होने से ऊँचाई लगभग 3 सेमी ज़्यादा आती है।",
    ],
    [
      "Start दबाएँ, फिर लाल बटन",
      "कैमरा A4 शीट खुद ढूँढ लेता है। विद्यार्थी सीधे सामने देखे, ठुड्डी सीधी रखे और {sec} सेकंड स्थिर खड़ा रहे।",
    ],
    [
      "अच्छी रीडिंग के लिए",
      "टोपी या जूड़ा नहीं। खुले बाल दबाकर समतल करें: ऊँचाई बालों के सिरे तक मापी जाती है।\nबाल कानों से हटे हों।\nतस्वीर में कोई और न हो।\nविद्यार्थी के पीछे तेज़ खिड़की या रोशनी न हो।\nसिर से एड़ी तक पूरा शरीर दिखना चाहिए।\nA4 शीट मिलने के बाद फ़ोन न हिलाएँ।",
    ],
  ],
});

/**
 * The steps in a language, with the stand-still time filled in.
 * @param {string} lang @param {number} sec
 * @returns {Array<{title: string, detail: string, tips: boolean}>}
 */
export function heightSteps(lang, sec) {
  const list = lang === "hi" ? HEIGHT_STEPS.hi : HEIGHT_STEPS.en;
  return list.map(([title, detail], i) => ({
    title,
    detail: detail.replace("{sec}", String(sec)),
    tips: i === list.length - 1,
  }));
}
