// Ball throw: the camera set-up screen (the shared one, src/tests/shared/setupSheet.js): where the phone stands,
// the athlete's height, which gives the size, and the ball. No tape, no marker, nothing to tap (user, 28 Dec
// 2026). Page wiring only: nothing here measures.
import { ICON } from "../../ui/parts/kit.js";
import { bindSetupSheet, setupSheetHtml } from "../shared/setupSheet.js";

const L = (/** @type {string} */ lang, /** @type {string} */ en, /** @type {string} */ hi) => (lang === "hi" ? hi : en);

/** @param {string} lang */
export const throwSetupHtml = lang =>
  setupSheetHtml(lang, null, {
    rows: [
      { id: "btView", icon: ICON.camera, title: L(lang, "Room to throw", "फेंकने की जगह"), fixed: true },
      { id: "btHeight", icon: ICON.ruler, title: L(lang, "Height", "ऊँचाई"), fixed: true },
      { id: "btBall", icon: ICON.info, title: L(lang, "Ball", "गेंद"), fixed: true },
    ],
  });

/** @typedef {import("../shared/setupSheet.js").SetupState & {heightCm: number|null, ballKg: number|null}} ThrowSetup */
/** @param {ThrowSetup} s @param {string} lang @returns {import("../shared/setupSheet.js").SetupWords} */
export const throwSetupWords = (s, lang) => {
  const has = s.heightCm !== null;
  const leans = s.problem === "phone";
  const warn = has
    ? ""
    : L(
        lang,
        "The height is not measured yet: the result is amber at best. Do the Height test first.",
        "ऊँचाई अभी नापी नहीं गई: नतीजा अधिकतम एम्बर होगा। पहले ऊँचाई टेस्ट करें।",
      );
  const tick = s.declNeeded ? L(lang, "Before Done: tick both statements.", "हो गया से पहले: दोनों कथनों पर टिक करें।") : "";
  return {
    pill: leans
      ? L(lang, "Level the phone", "फ़ोन को सीधा करें")
      : has
        ? L(lang, "Ready", "तैयार")
        : L(lang, "Height missing", "ऊँचाई नहीं है"),
    good: has && !leans,
    a4: "",
    ground: "",
    problem: leans ? L(lang, "The phone is leaning. Level it on the stand.", "फ़ोन झुका है। इसे स्टैंड पर सीधा करें।") : "",
    rows: {
      btView: L(
        lang,
        "Phone sideways on a stand, about 1 m high, about 10 m to the side. Athlete near one edge, the free side behind their back.",
        "फ़ोन स्टैंड पर आड़ा, लगभग 1 मीटर ऊँचा, बगल में लगभग 10 मीटर दूर। एथलीट एक किनारे के पास, पीठ के पीछे खाली जगह।",
      ),
      btHeight: has ? `${s.heightCm} cm` : L(lang, "Not measured", "नापी नहीं गई"),
      btBall: s.ballKg ? `${s.ballKg} kg` : L(lang, "Gender needed", "लिंग चाहिए"),
    },
    need: [warn, tick].filter(Boolean).join("\n"),
    done: s.ready && !leans,
  };
};

/** @param {Document} doc @param {Omit<Parameters<typeof bindSetupSheet>[1], "words"|"rows">} o */
export const bindThrowSetup = (doc, o) =>
  bindSetupSheet(doc, { ...o, words: throwSetupWords, rows: ["btView", "btHeight", "btBall"] });
