// @ts-nocheck
// Longer texts of the pages, English and Hindi.
import { t } from "../shared/i18n.js";

const TX = {
  limFps: [
    "At 30 fps the top of the jump can fall between frames, so the result may be a few cm low. A re-test will not change this.",
    "30 fps पर कूद का शिखर फ़्रेमों के बीच छूट सकता है, इसलिए परिणाम कुछ cm कम हो सकता है। दोबारा टेस्ट से यह नहीं बदलेगा।",
  ],
  limHair: ["Untied hair can add 1–4 cm to the reading.", "खुले बाल रीडिंग में 1–4 cm जोड़ सकते हैं।"],
  notRun: ["Not yet run in this session", "इस सत्र में अभी नहीं हुआ"],
  plan: ["AI timing is not available in this version yet", "AI टाइमिंग इस संस्करण में अभी उपलब्ध नहीं"],
  measured: ["Measured against a physical reference in the frame", "फ़्रेम में भौतिक संदर्भ के विरुद्ध मापा गया"],
  scaleAmber: [
    "The scale was measured from the A4 sheet. The result is amber for the reasons below, not because of the scale.",
    "स्केल A4 शीट से मापा गया। नतीजा नीचे लिखे कारणों से एम्बर है, स्केल की वजह से नहीं।",
  ],
  estimate: ["Estimated without a physical reference in the frame", "फ़्रेम में भौतिक संदर्भ के बिना अनुमानित"],
  reps: ["Each rep checked against the Handbook rules", "हर रेप हैंडबुक नियमों से जाँचा गया"],
  scale: ["Entered by coach from a scale", "कोच ने मशीन से देखकर दर्ज किया"],
  tape: ["Measured with a tape by the coach", "कोच ने टेप से मापा"],
  watch: ["Timed by the coach with a stopwatch", "कोच ने स्टॉपवॉच से समय लिया"],
  manual: ["Entered manually by the assessor", "मूल्यांकनकर्ता ने मैन्युअल दर्ज किया"],
  sprintM: [
    "Timed from video: first movement to the torso at the finish line",
    "वीडियो से समय: पहली हरकत से धड़ के फ़िनिश रेखा तक",
  ],
  sprintA: [
    "Timed from video with reduced confidence (frame rate or tracking)",
    "वीडियो से समय, कम विश्वसनीयता (फ़्रेम रेट या ट्रैकिंग)",
  ],
  limSprint: [
    "Resolution is one video frame (about 33 ms at 30 fps). The start is the first visible movement and can be picked up one or two frames late, so a time can read slightly short.",
    "रिज़ॉल्यूशन एक वीडियो फ़्रेम (30 fps पर लगभग 33 ms) है। शुरुआत पहली दिखने वाली हरकत है और एक-दो फ़्रेम देर से पकड़ी जा सकती है, इसलिए समय थोड़ा कम दिख सकता है।",
  ],
  ballM: [
    "Distance read from video: where the ball first landed, against a marker of known distance",
    "वीडियो से दूरी: गेंद पहली बार जहाँ गिरी, ज्ञात दूरी के मार्कर के सापेक्ष",
  ],
  ballA: [
    "Distance read from video with reduced confidence (landing beyond the marker or sparse tracking)",
    "वीडियो से दूरी, कम विश्वसनीयता (मार्कर से आगे गिरना या कम ट्रैकिंग)",
  ],
  limBall: [
    "The distance is read in the image plane, so it is right only if the ball lands along the tape, level with the marker. A landing beyond the marker uses an extended scale.",
    "दूरी चित्र के तल में पढ़ी जाती है, इसलिए तभी सही है जब गेंद टेप के साथ, मार्कर के बराबर गिरे। मार्कर से आगे गिरने पर बढ़ाया हुआ स्केल उपयोग होता है।",
  ],
  retBall: [
    "Place the marker near or beyond the landing point, keep the landing in clear view, and throw again",
    "मार्कर को गिरने के स्थान के पास या आगे रखें, गिरने की जगह साफ़ दिखे, और फिर फेंकें",
  ],
  runM: [
    "Timed from video: first movement to the torso crossing the line after the last lap",
    "वीडियो से समय: पहली हरकत से अंतिम चक्कर के बाद धड़ के रेखा पार करने तक",
  ],
  runA: [
    "Timed from video with reduced confidence (uneven laps, frame rate or tracking)",
    "वीडियो से समय, कम विश्वसनीयता (असमान चक्कर, फ़्रेम रेट या ट्रैकिंग)",
  ],
  limRun: [
    "Laps are counted from crossings of the line, so the distance is right only if the lap length was set correctly and the course was measured. Resolution is one video frame.",
    "चक्कर रेखा पार करने से गिने जाते हैं, इसलिए दूरी तभी सही है जब चक्कर की लंबाई सही रखी गई और कोर्स नापा गया। रिज़ॉल्यूशन एक वीडियो फ़्रेम है।",
  ],
  shuttleA: [
    "Timed from video over four lengths of 10 m; touching the lines cannot be verified",
    "वीडियो से 10 मीटर के चार चरणों का समय; रेखाओं को छूना जाँचा नहीं जा सकता",
  ],
  limShuttle: [
    "Touching the lines with the hand cannot be verified from video, so a turn is counted when the athlete reaches the line. Resolution is one video frame and the start can be picked up one or two frames late.",
    "रेखाओं को हाथ से छूना वीडियो से जाँचा नहीं जा सकता, इसलिए एथलीट के रेखा तक पहुँचने पर मोड़ गिना जाता है। रिज़ॉल्यूशन एक फ़्रेम है और शुरुआत एक-दो फ़्रेम देर से पकड़ी जा सकती है।",
  ],
  retSprint: [
    "Re-run with the phone on a stand or a fixed surface, both lines in view, and at least 30 fps",
    "फ़ोन को स्टैंड या स्थिर सतह पर रखकर, दोनों रेखाएँ दिखाते हुए, कम से कम 30 fps पर दोबारा चलाएँ",
  ],
};

export const X = k => t(TX[k][0], TX[k][1]);

export const BW = () => ({
  G: t("Green", "हरा"),
  A: t("Amber", "पीला"),
  R: t("Rejected", "अस्वीकृत"),
  P: t("Not recorded", "दर्ज नहीं"),
  N: t("Not available yet", "अभी उपलब्ध नहीं"),
});
