// Height: the camera set-up screen (the shared one, src/tests/shared/setupSheet.js, with the ground line as its
// second row and Height's words).
import { ICON } from "../../ui/parts/kit.js";
import { bindSetupSheet, setupSheetHtml } from "../shared/setupSheet.js";
/** @typedef {import("../shared/setupSheet.js").SetupState} SetupState */

/** @param {string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);

/**
 * The overlay's HTML, put inside the camera box.
 * @param {string} lang
 * @returns {string}
 */
export function heightSetupHtml(lang) {
  return setupSheetHtml(lang, { icon: ICON.ground, title: L(lang, "Ground line", "ज़मीन की रेखा") });
}

/** Which way to turn the phone, for someone looking at the wall. @param {SetupState} s @param {string} lang */
const turnWords = (s, lang) =>
  !s.turnTo
    ? ""
    : (s.turnTo === "right"
        ? L(
            lang,
            "Face the wall and turn the phone slowly to the right, or move the A4 sheet closer to the student.",
            "दीवार की ओर मुँह करके फ़ोन को धीरे-धीरे दाईं ओर घुमाएँ, या A4 शीट को विद्यार्थी के और पास लगाएँ।",
          )
        : L(
            lang,
            "Face the wall and turn the phone slowly to the left, or move the A4 sheet closer to the student.",
            "दीवार की ओर मुँह करके फ़ोन को धीरे-धीरे बाईं ओर घुमाएँ, या A4 शीट को विद्यार्थी के और पास लगाएँ।",
          )) +
      (s.problem === "turn" ? "" : L(lang, " If not, the result may be amber.", " नहीं तो नतीजा एम्बर हो सकता है।"));

/**
 * The words of the pill and the two rows for a state. Pure, so it is tested without a page.
 * @param {SetupState} s @param {string} lang
 */
export function setupWords(s, lang) {
  return {
    pill:
      s.problem === "phone"
        ? L(lang, "Stand the phone up straight", "फ़ोन को सीधा खड़ा करें")
        : s.problem === "sheet"
          ? L(lang, "The sheet is not straight", "शीट सीधी नहीं है")
          : s.problem === "turn"
            ? L(lang, "Phone is turned sideways", "फ़ोन एक तरफ़ मुड़ा है")
            : s.a4 === "found"
              ? L(lang, "A4 sheet found", "A4 शीट मिल गई")
              : s.a4 === "moved"
                ? L(lang, "Phone moved. Finding the sheet", "फ़ोन हिला। शीट खोज रहे हैं")
                : s.a4 === "lost"
                  ? L(lang, "A4 sheet not in view", "A4 शीट नहीं दिख रही")
                  : L(lang, "Finding the A4 sheet", "A4 शीट खोज रहे हैं"),
    a4:
      s.a4 === "found"
        ? L(lang, "Found. Tap here to fix it by hand.", "मिल गई। हाथ से ठीक करने के लिए यहाँ टैप करें।")
        : L(
            lang,
            "Flat on the wall, whole sheet in view. Tap here to mark it by hand.",
            "दीवार पर सपाट, पूरी शीट दिखे। हाथ से चिह्नित करने के लिए यहाँ टैप करें।",
          ),
    ground:
      s.ground === "manual"
        ? L(
            lang,
            "Set by hand. Tap here to put it back on the heels.",
            "हाथ से रखी गई। एड़ियों पर वापस लाने के लिए यहाँ टैप करें।",
          )
        : s.ground === "auto"
          ? L(lang, "Found.", "मिल गई।")
          : L(
              lang,
              "Not needed to start. The app finds it when the student stands at the wall.",
              "शुरू करने के लिए ज़रूरी नहीं। विद्यार्थी के दीवार पर खड़े होने पर ऐप इसे खोज लेता है।",
            ),
    problem:
      s.problem === "phone"
        ? L(
            lang,
            "The phone is leaning, which makes the height wrong. Put it on a stand, upright and level.",
            "फ़ोन झुका है, इससे ऊँचाई ग़लत आती है। इसे स्टैंड पर सीधा और समतल रखें।",
          )
        : s.problem === "sheet"
          ? L(
              lang,
              "Stick the sheet flat and upright on the wall, right beside the student, and point the phone straight at the wall.",
              "शीट को दीवार पर, विद्यार्थी के ठीक बगल में, सपाट और सीधा चिपकाएँ, और फ़ोन को दीवार के ठीक सामने रखें।",
            )
          : turnWords(s, lang),
    need:
      s.ready || s.problem
        ? ""
        : s.a4 !== "found" && s.declNeeded
          ? L(
              lang,
              "Before Done: the A4 sheet must be found, and both statements ticked.",
              "हो गया से पहले: A4 शीट मिलनी चाहिए और दोनों कथनों पर टिक होना चाहिए।",
            )
          : s.a4 !== "found"
            ? L(lang, "Before Done: the A4 sheet must be found.", "हो गया से पहले: A4 शीट मिलनी चाहिए।")
            : s.declNeeded
              ? L(lang, "Before Done: tick both statements.", "हो गया से पहले: दोनों कथनों पर टिक करें।")
              : "",
    done: s.ready,
  };
}

/**
 * Wires the overlay with Height's words.
 * @param {Document} doc
 * @param {Omit<Parameters<typeof bindSetupSheet>[1], "words">} o
 */
export function bindHeightSetup(doc, o) {
  return bindSetupSheet(doc, { ...o, words: setupWords });
}
