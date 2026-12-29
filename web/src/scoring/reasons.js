// The catalogue of result codes, and the renderers that turn a code and its numbers into words.
//
// A stored result never holds display text (KI-007): a reason, a method and an audit line are { code, params } and
// the words are made here, when a screen, the report card, the PDF or an export shows them, in the language of
// that moment. A result made in Hindi and read in English (or the other way round) therefore reads correctly.
//
// Every code has an English and a Hindi template. A template names its numbers as {name}, {name:N} (N decimals),
// {name:pct} (a 0..1 share as a whole percent), {name:mmss} (seconds as m:ss) or {name:code} (the value is itself
// a code of this catalogue, rendered in the same language). An array value is joined with ", ", or with the text
// after a second colon: {legs:2: + }. A missing or non-finite value reads as "–".
//
// Pure: no DOM, no clock.
import { formatMinSec } from "../shared/format.js";

/** @typedef {{code: string, params?: Record<string, unknown>}} Reason */
/** @typedef {"en"|"hi"} Lang */
/**
 * kind: reject (a red result), reason (why a result is amber), method (how a valid result was measured), audit
 * (a detail line), part (a phrase inside another template). foul: a rejection for a broken rule (the athlete's
 * fault); the others are technical. Which of them use an attempt is decided by src/protocol/rejections.js (a
 * foul does, a technical rejection does not); the assessor's own retake is src/scoring/attempts.js (C23).
 * @typedef {{kind: "reject"|"reason"|"method"|"audit"|"part", en: string, hi: string, foul?: boolean, label?:
 *   string}} Entry
 */

/** @type {Record<string, Entry>} */
const C = {};

/**
 * @param {string} code @param {Entry["kind"]} kind @param {string} en @param {string} hi
 * @param {{foul?: boolean, label?: string}} [o]
 */
function def(code, kind, en, hi, o = {}) {
  C[code] = { kind, en, hi, ...o };
}

// Hindi marked NEW-HI is written for this catalogue and has not been read by a native speaker
// (docs/Known_Issues.md KI-005).

// ---- Why a result is amber: caps from the clip, the phone and the video ----
def(
  "SHORT_CLIP",
  "reason",
  "Short clip: {seconds:2} s recorded, under the {minSec:0} s minimum, so the result is capped at amber",
  "छोटी क्लिप: {seconds:2} सेकंड रिकॉर्ड हुए, न्यूनतम {minSec:0} सेकंड से कम, इसलिए नतीजा पीले पर सीमित है",
); // NEW-HI

def(
  "FRAME_RATE_LOW",
  "reason",
  "Reduced accuracy: the frame rate of {fps:0} fps is under the {need} fps this test needs for a green result, so the result is capped at amber",
  "कम सटीकता: फ़्रेम रेट {fps:0} fps है, हरे नतीजे के लिए इस टेस्ट को {need} fps चाहिए, इसलिए नतीजा पीले पर सीमित है",
); // NEW-HI

def(
  "POSE_ON_CPU",
  "reason",
  "Reduced accuracy: this phone ran the pose model on the CPU, which is too slow to follow a jump closely, so the result is capped at amber",
  "कम सटीकता: इस फ़ोन ने पोज़ मॉडल CPU पर चलाया, जो कूद को बारीकी से पकड़ने के लिए बहुत धीमा है, इसलिए नतीजा पीले पर सीमित है",
); // NEW-HI

def(
  "VIDEO_BELOW_REQUIRED",
  "reason",
  "Video quality: the camera gave {w}x{h} at {fps:1} fps, below {reqW}x{reqH} at {reqFps} fps, so the result is capped at amber",
  "वीडियो की गुणवत्ता: कैमरे ने {w}x{h}, {fps:1} fps दिया, जो {reqW}x{reqH}, {reqFps} fps से कम है, इसलिए नतीजा पीले पर सीमित है",
); // NEW-HI

// ---- The confidence meter (src/scoring/confidenceMeter.js) and the checks added after the virtual tests of 27
// Dec 2026 ----
def(
  "CONFIDENCE_SCORE",
  "reason",
  "The checks add up to {score:0} of 100 points; green needs {minScore:0}",
  "जाँचों के {score:0} / 100 अंक बने; हरे के लिए {minScore:0} चाहिए",
); // NEW-HI

def(
  "CHECK_NOT_DONE",
  "reason",
  "This could not be checked, so the result cannot be green: {what:code}",
  "इसकी जाँच नहीं हो सकी, इसलिए नतीजा हरा नहीं हो सकता: {what:code}",
); // NEW-HI

def(
  "VJ_MOVED_UNSURE",
  "reason",
  "The athlete did not land where they stood for line 1 ({cm:1} cm off). Coming closer to the phone makes the jump look higher. Next time: jump straight up and land on the same spot; a mark on the floor helps",
  "एथलीट वहाँ नहीं उतरा जहाँ रेखा 1 के समय खड़ा था ({cm:1} सेमी का अंतर)। फ़ोन के पास आने से कूद ऊँची दिखती है। अगली बार: सीधे ऊपर कूदें और उसी जगह उतरें; ज़मीन पर निशान मदद करता है",
); // NEW-HI

def(
  "VJ_SCALE_BODY_DISAGREE",
  "reason",
  "The A4 sheet and your measured height differ by {pct:0} percent. Stand so that the raised hand almost touches the wall with the sheet",
  "A4 शीट और आपकी मापी गई ऊँचाई में {pct:0} प्रतिशत का अंतर है। ऐसे खड़े हों कि उठा हुआ हाथ शीट वाली दीवार को लगभग छुए",
); // NEW-HI

def(
  "VJ_SIZE_UNSURE",
  "reason",
  "The athlete's size could not be read surely, and the centimetres come from it. Next time: stand straight and still for a second before raising the arm, arms down, head and feet in the picture, on the spot of the jump",
  "एथलीट का आकार पक्का नहीं पढ़ा जा सका, और सेंटीमीटर उसी से मिलते हैं। अगली बार: हाथ उठाने से पहले कूदने की जगह पर एक सेकंड सीधे और स्थिर खड़े रहें, हाथ नीचे, सिर और पैर तस्वीर में",
); // NEW-HI

def(
  "VJ_ARM_LENGTH",
  "reason",
  "The raised arm was {cm:0} cm longer or shorter in the jump than at line 1, so it was not fully stretched both times. Next time: stretch the arm fully for line 1 and again at the top of the jump",
  "कूद में उठा हाथ रेखा 1 से {cm:0} सेमी लंबा या छोटा दिखा, यानी दोनों बार पूरा नहीं तना था। अगली बार: रेखा 1 पर और कूद के शिखर पर हाथ पूरा तानें",
); // NEW-HI

def(
  "VJ_NEAR_FEET_MORE",
  "reason",
  "The feet rose {feetCm:0} cm but the hand only {handCm:0} cm. The knees were probably pulled up, or the hand was not at its highest. Next time: keep the legs straight in the air and reach as high as possible at the top",
  "पैर {feetCm:0} सेमी उठे पर हाथ केवल {handCm:0} सेमी। शायद घुटने ऊपर खींचे गए या हाथ सबसे ऊपर नहीं था। अगली बार: हवा में पैर सीधे रखें और शिखर पर हाथ जितना ऊँचा हो सके पहुँचाएँ",
); // NEW-HI

def(
  "VJ_NEAR_HAND_MORE",
  "reason",
  "The hand rose {handCm:0} cm but the feet only {feetCm:0} cm. The arm was probably not fully stretched at line 1. Next time: stretch the arm and shoulder fully before the 3, 2, 1",
  "हाथ {handCm:0} सेमी उठा पर पैर केवल {feetCm:0} सेमी। शायद रेखा 1 पर हाथ पूरा तना नहीं था। अगली बार: 3, 2, 1 से पहले हाथ और कंधा पूरा तानें",
); // NEW-HI

def(
  "VJ_AIR_MORE",
  "reason",
  "The hand lines give {handCm:0} cm, but the time in the air fits a jump of {airCm:0} cm. The hand was probably not at its highest at the top. Next time: stretch the arm fully upwards at the top of the jump",
  "हाथ की रेखाएँ {handCm:0} सेमी देती हैं, पर हवा में रहने का समय {airCm:0} सेमी की कूद बताता है। शायद शिखर पर हाथ सबसे ऊपर नहीं था। अगली बार: कूद के शिखर पर हाथ पूरा ऊपर तानें",
); // NEW-HI

def(
  "VJ_AIR_LESS",
  "reason",
  "The hand lines give {handCm:0} cm, but the time in the air fits a jump of only {airCm:0} cm. The arm was probably not fully stretched at line 1. Next time: stretch the arm and shoulder fully before the 3, 2, 1",
  "हाथ की रेखाएँ {handCm:0} सेमी देती हैं, पर हवा में रहने का समय केवल {airCm:0} सेमी की कूद बताता है। शायद रेखा 1 पर हाथ पूरा तना नहीं था। अगली बार: 3, 2, 1 से पहले हाथ और कंधा पूरा तानें",
); // NEW-HI

def(
  "VJ_AIR_DISAGREE",
  "reason",
  "The hand lines give {handCm:0} cm, but the time in the air fits a jump of {airCm:0} cm. That is too far apart to trust fully. Check both lines on the picture. Next time: stretch the arm fully at line 1 and again at the top",
  "हाथ की रेखाएँ {handCm:0} सेमी देती हैं, पर हवा में रहने का समय {airCm:0} सेमी की कूद बताता है। यह अंतर पूरे भरोसे के लिए बहुत है। तस्वीर पर दोनों रेखाएँ जाँचें। अगली बार: रेखा 1 पर और शिखर पर हाथ पूरा तानें",
); // NEW-HI

def(
  "VJ_AIR_NOT_READ",
  "reason",
  "The time in the air could not be read, so the jump was not checked a second way. Next time: keep both feet in the picture until after landing, in good light",
  "हवा में रहने का समय नहीं पढ़ा जा सका, इसलिए कूद की दूसरी जाँच नहीं हुई। अगली बार: उतरने के बाद तक दोनों पैर तस्वीर में रखें, अच्छी रोशनी में",
); // NEW-HI

def(
  "VJ_NEAR_ARM",
  "reason",
  "The raised arm was {cm:1} cm longer or shorter in the jump than at line 1; {maxCm:0} cm is the limit. Next time: stretch the arm fully both times",
  "कूद में उठा हाथ रेखा 1 से {cm:1} सेमी लंबा या छोटा दिखा; सीमा {maxCm:0} सेमी है। अगली बार: दोनों बार हाथ पूरा तानें",
); // NEW-HI

def(
  "VJ_NEAR_SPOT",
  "reason",
  "The athlete moved off the spot between line 1 and landing: {cm:1} cm, and {maxCm:0} cm is the limit. Next time: jump straight up and land where you stood; a mark on the floor helps",
  "रेखा 1 और उतरने के बीच एथलीट जगह से हटा: {cm:1} सेमी, और सीमा {maxCm:0} सेमी है। अगली बार: सीधे ऊपर कूदें और वहीं उतरें जहाँ खड़े थे; ज़मीन पर निशान मदद करता है",
); // NEW-HI

def(
  "VJ_SHAKE_UNKNOWN",
  "reason",
  "The background is plain, so the app could not see whether the phone moved during the jump. Next time: choose a place with some objects or marks behind the athlete",
  "पीछे का हिस्सा सादा है, इसलिए ऐप नहीं देख सका कि कूद के समय फ़ोन हिला या नहीं। अगली बार: ऐसी जगह चुनें जहाँ एथलीट के पीछे कुछ चीज़ें या निशान हों",
); // NEW-HI

def(
  "VJ_CLIP_NOT_READ",
  "reason",
  "The recording could not be read again, so this is only the quick reading made while recording",
  "रिकॉर्डिंग दोबारा पढ़ी नहीं जा सकी, इसलिए यह केवल रिकॉर्डिंग के समय की त्वरित रीडिंग है",
); // NEW-HI

def(
  "PHONE_TILT_UNKNOWN",
  "reason",
  "The phone gave no tilt, so a tilted phone could not be corrected",
  "फ़ोन ने झुकाव नहीं बताया, इसलिए झुके फ़ोन का सुधार नहीं हो सका",
); // NEW-HI

def(
  "PHONE_LEANS",
  "reason",
  "The phone was tilted {deg:1}°, more than {maxDeg:0}°. Set it upright",
  "फ़ोन {deg:1}° झुका था, {maxDeg:0}° से अधिक। उसे सीधा रखें",
); // NEW-HI

def(
  "RUN_IDENTITY_UNVERIFIED",
  "reason",
  "The camera counts everybody who crosses the line and cannot tell who it was. Check the lap times",
  "कैमरा लाइन पार करने वाले हर व्यक्ति को गिनता है और नहीं बता सकता कि वह कौन था। चक्करों के समय जाँचें",
); // NEW-HI

def(
  "BALL_BESIDE_TAPE",
  "reason",
  "The ball did not land on the tape line, so the distance is less sure. Check it with the tape",
  "गेंद टेप की रेखा पर नहीं गिरी, इसलिए दूरी कम पक्की है। टेप से जाँचें",
); // NEW-HI

def(
  "BJ_FEET_APART_UNSURE",
  "reason",
  "The feet were {cm:0} cm apart for a moment in the air. Check that the take-off was with both feet",
  "हवा में एक पल पैर {cm:0} सेमी अलग थे। जाँचें कि कूद दोनों पैरों से शुरू हुई",
); // NEW-HI

def(
  "SITREACH_TIP_ESTIMATED",
  "reason",
  "The fingertip could not be told apart from the leg or the foot, so it is estimated from the hand. Read the tape yourself",
  "उँगली का सिरा पैर से अलग नहीं दिखा, इसलिए हाथ से अनुमान लगाया गया। टेप खुद पढ़ें",
); // NEW-HI

def(
  "SITUP_OUT_OF_VIEW",
  "reason",
  "The athlete was not seen for {sec:0} seconds, so sit-ups may be missing",
  "एथलीट {sec:0} सेकंड तक नहीं दिखा, इसलिए कुछ सिट-अप छूटे हो सकते हैं",
); // NEW-HI

def("CHECK_SCALE", "part", "the ruler (sheet, tape or lines)", "पैमाना (शीट, टेप या रेखाएँ)"); // NEW-HI

def("CHECK_SEEN", "part", "the athlete clearly seen", "एथलीट साफ़ दिखना"); // NEW-HI

def("CHECK_PHONE", "part", "the phone steady and level", "फ़ोन स्थिर और समतल"); // NEW-HI

def("CHECK_RULES", "part", "the rules of the test", "टेस्ट के नियम"); // NEW-HI

def("CHECK_SECOND", "part", "a second way of measuring", "मापने का दूसरा तरीका"); // NEW-HI

def("CHECK_TAKE", "part", "one unbroken recording", "बिना रुकावट की एक रिकॉर्डिंग"); // NEW-HI

def(
  "CONFIDENCE_LOW",
  "reject",
  "Not saved: too little could be checked ({score:0} of 100 points, {minScore:0} needed). Fix the points below and record again.",
  "सहेजा नहीं गया: बहुत कम जाँच हो सकी ({score:0} / 100 अंक, {minScore:0} चाहिए)। नीचे की बातें ठीक करके फिर रिकॉर्ड करें।",
); // NEW-HI

def(
  "VJ_NOT_A_JUMP",
  "reject",
  "Not a jump: the feet stayed up longer than anybody can jump. Jump from the floor, not from or onto a step or box, and do not touch the phone.",
  "यह कूद नहीं थी: पैर इतनी देर ऊपर रहे जितना कोई कूद नहीं सकता। ज़मीन से कूदें, सीढ़ी या बॉक्स से नहीं, और फ़ोन को न छुएँ।",
); // NEW-HI

def(
  "VJ_ARM_BENT",
  "reject",
  "The arm was bent at the standing reach (elbow {deg:0}°, at least {minDeg:0}° needed). Stretch the arm fully, hold it, then jump.",
  "स्टैंडिंग रीच पर हाथ मुड़ा था (कोहनी {deg:0}°, कम से कम {minDeg:0}° चाहिए)। हाथ पूरा तानें, रोकें, फिर कूदें।",
); // NEW-HI

def(
  "BJ_LEFT_PICTURE",
  "reject",
  "The landing was outside the picture. Put the phone further back, with the line near the side where the jump starts, and record again.",
  "उतरने की जगह तस्वीर से बाहर थी। फ़ोन और पीछे रखें, रेखा उस किनारे के पास हो जहाँ से कूद शुरू होती है, और फिर रिकॉर्ड करें।",
); // NEW-HI

// ---- Why a result is amber: what the measurement itself saw ----
def(
  "NOT_SIDE_ON",
  "reason",
  "The athlete was side-on in only {share:pct}% of the frames. Next time: keep one shoulder towards the phone from line 1 until landing",
  "एथलीट केवल {share:pct}% तस्वीरों में बगल से दिखा। अगली बार: रेखा 1 से उतरने तक एक कंधा फ़ोन की ओर रखें",
); // NEW-HI

def(
  "CROSS_CHECK_DISAGREE",
  "reason",
  "The hand and the feet did not rise by a matching amount, so one of them was read wrongly or the body was not stretched. Next time: arm fully stretched at line 1, legs straight in the air, hand as high as possible at the top",
  "हाथ और पैर मेल खाती ऊँचाई तक नहीं उठे, यानी एक की रीडिंग ग़लत है या शरीर तना नहीं था। अगली बार: रेखा 1 पर हाथ पूरा तना, हवा में पैर सीधे, शिखर पर हाथ जितना ऊँचा हो सके",
); // NEW-HI

def(
  "NO_TAPE_REFERENCE",
  "reason",
  "No scale reference in the frame: the scale comes from the athlete's height, {cm:1} cm (Height test), so the result is amber",
  "फ़्रेम में स्केल का संदर्भ नहीं: स्केल एथलीट की ऊँचाई {cm:1} cm (ऊँचाई टेस्ट) से लिया गया, इसलिए नतीजा पीला है",
); // NEW-HI

def(
  "NO_TAPE_REFERENCE_AGE",
  "reason",
  "No scale reference in the frame: the scale comes from the height for the athlete's age, {cm:0} cm (Height not measured yet), so the result is amber",
  "फ़्रेम में स्केल का संदर्भ नहीं: स्केल एथलीट की आयु की ऊँचाई {cm:0} cm से लिया गया (ऊँचाई अभी मापी नहीं गई), इसलिए नतीजा पीला है",
); // NEW-HI

def(
  "TRAVEL_DISAGREE",
  "reason",
  "The toe and heel points disagree with how far the body travelled, so the confidence is lowered",
  "पंजे और एड़ी के बिंदु शरीर की चली दूरी से मेल नहीं खाते, इसलिए विश्वसनीयता घटाई गई",
); // NEW-HI

def(
  "FINISH_FROM_MOTION_CENTRE",
  "reason",
  "The finish was read from the motion centre, not the torso, because {why:code}; capped at amber",
  "फ़िनिश धड़ के बजाय गति के केंद्र से पढ़ा गया, क्योंकि {why:code}; पीले पर सीमित",
); // NEW-HI

def(
  "HAND_HELD",
  "reason",
  "Hand-held: the camera moved {camPct:1}% of the frame, so the result may be less accurate",
  "फ़ोन हाथ में था: कैमरा फ़्रेम का {camPct:1}% हिला, इसलिए नतीजा कम सटीक हो सकता है",
); // NEW-HI

def(
  "FRAME_TIME_HIGH",
  "reason",
  "Slow analysis: {frameMs:2} ms per frame, over the {maxMs} ms allowed for a green result",
  "धीमा विश्लेषण: प्रति फ़्रेम {frameMs:2} ms, हरे नतीजे के लिए अनुमत {maxMs} ms से अधिक",
); // NEW-HI

def(
  "TRACKING_GAPS",
  "reason",
  "{gaps} tracking gaps, over the {maxGaps} allowed for a green result",
  "{gaps} ट्रैकिंग अंतराल, हरे नतीजे के लिए अनुमत {maxGaps} से अधिक",
); // NEW-HI

def(
  "TIMING_PICTURE_FROZE",
  "reason",
  "The picture froze for {forSec:1} s during the run, so the finish may have been missed and the time may be wrong. Record again",
  "दौड़ के दौरान तस्वीर {forSec:1} सेकंड रुक गई, इसलिए फ़िनिश छूट सकती है और समय गलत हो सकता है। दोबारा रिकॉर्ड करें",
); // NEW-HI

def(
  "START_SIGNAL_WEAK",
  "reason",
  "The start signal was only {ratio:2} times the noise, under the {minRatio:1} times needed for a green result",
  "शुरुआत का संकेत शोर का केवल {ratio:2} गुना था, हरे नतीजे के लिए {minRatio:1} गुना चाहिए",
); // NEW-HI

def(
  "LAPS_UNEVEN",
  "reason",
  "The lap times were uneven, so the result is amber",
  "चक्करों के समय असमान थे, इसलिए नतीजा पीला है",
); // NEW-HI

def(
  "SHUTTLE_LINES_UNVERIFIED",
  "reason",
  "Touching the lines cannot be verified from video, so the result is amber",
  "रेखाओं को छूना वीडियो से जाँचा नहीं जा सकता, इसलिए नतीजा पीला है",
);

def(
  "BALL_BEYOND_MARKER",
  "reason",
  "The ball landed beyond the marker, so an extended scale was used",
  "गेंद मार्कर से आगे गिरी, इसलिए बढ़ाया हुआ स्केल उपयोग हुआ",
); // NEW-HI

def(
  "BALL_SPARSE_TRACKING",
  "reason",
  "The ball was tracked on only a few points near the landing",
  "गिरने की जगह के पास गेंद केवल कुछ बिंदुओं पर ट्रैक हुई",
); // NEW-HI

def(
  "HEIGHT_NO_REFERENCE",
  "reason",
  "Not every reading was measured against the A4 sheet, so the result is amber",
  "हर माप A4 शीट से नहीं लिया गया, इसलिए नतीजा पीला है",
); // NEW-HI

def(
  "HEIGHT_SPREAD",
  "reason",
  "The height readings varied by {spread:2} cm, over the {maxCm:1} cm allowed for a green result",
  "ऊँचाई की रीडिंग में {spread:2} cm का अंतर रहा, हरे नतीजे के लिए अनुमत {maxCm:1} cm से अधिक",
); // NEW-HI

def(
  "HEIGHT_HEAD_ROLL",
  "reason",
  "The head was tilted by {roll:2} degrees, over the {maxDeg} degrees allowed for a green result",
  "सिर {roll:2} डिग्री झुका था, हरे नतीजे के लिए अनुमत {maxDeg} डिग्री से अधिक",
); // NEW-HI

def(
  "HEIGHT_POSTURE_UNVERIFIED",
  "reason",
  "The legs were not in view, so the standing posture could not be checked",
  "पैर फ़्रेम में नहीं थे, इसलिए सीधे खड़े होने की जाँच नहीं हो सकी",
); // NEW-HI

// Height: the head top and the head checks (Step 2, J-B). KHOJ Test 1: the ruler "touches the vertex of the head".
def(
  "HEIGHT_VERTEX_ESTIMATED",
  "reason",
  "The top of the head was estimated from body proportions, not measured on the person outline, so the result is amber",
  "सिर का ऊपरी बिंदु व्यक्ति की रूपरेखा से मापा नहीं गया, शरीर के अनुपात से अनुमानित है, इसलिए नतीजा पीला है",
); // NEW-HI

def(
  "HEIGHT_VERTEX_DISAGREE",
  "reason",
  "The top of the head on the person outline differs by {diffCm:1} cm from the body-proportion estimate, over the {maxCm:1} cm allowed for a green result (hair, a hat or a bad outline?)",
  "व्यक्ति की रूपरेखा पर सिर का ऊपरी बिंदु शरीर-अनुपात के अनुमान से {diffCm:1} cm अलग है, हरे नतीजे के लिए अनुमत {maxCm:1} cm से अधिक (बाल, टोपी या खराब रूपरेखा?)",
); // NEW-HI

def(
  "HEIGHT_SCALE_FROM_ATHLETE",
  "reason",
  "The scale was set from the athlete's own typed height, not from a wall mark, tape or marker, so the reading is not an independent measurement and the result is amber",
  "स्केल एथलीट की स्वयं दर्ज ऊँचाई से तय किया गया, दीवार के निशान, टेप या मार्कर से नहीं, इसलिए यह स्वतंत्र माप नहीं है और नतीजा पीला है",
); // NEW-HI

def(
  "HEIGHT_HEAD_ROLL_UNVERIFIED",
  "reason",
  "The ears were not in view, so the head tilt could not be checked",
  "कान फ़्रेम में नहीं थे, इसलिए सिर के झुकाव की जाँच नहीं हो सकी",
); // NEW-HI

def(
  "HEIGHT_EYES_NOT_SEEN",
  "reason",
  "The eyes were not in view, so the nose was used to place the head and the top of the head is less certain",
  "आँखें फ़्रेम में नहीं थीं, इसलिए सिर की स्थिति नाक से ली गई और सिर का ऊपरी बिंदु कम निश्चित है",
); // NEW-HI

def(
  "HEIGHT_CLIP_NOT_READ",
  "reason",
  "The recording could not be read a second time, so nothing confirms this height",
  "रिकॉर्डिंग दूसरी बार पढ़ी नहीं जा सकी, इसलिए इस ऊँचाई की पुष्टि नहीं हुई",
); // NEW-HI

def(
  "HEIGHT_SHEET_NOT_SEEN",
  "reason",
  "Second reading: the A4 sheet was found in only {seen:0} of {total:0} pictures. Give it more light and keep it uncovered",
  "दूसरी जाँच: A4 शीट {total:0} में से केवल {seen:0} तस्वीरों में मिली। उस पर रोशनी बढ़ाएँ और उसे ढकने न दें",
); // NEW-HI

def(
  "HEIGHT_SHEET_VARIES",
  "reason",
  "Second reading: the length of the A4 sheet changed by {pct:1} %, more than the {maxPct:0} % allowed. Fix the sheet flat on the wall and keep the phone still",
  "दूसरी जाँच: A4 शीट की लंबाई {pct:1} % बदली, अनुमत {maxPct:0} % से अधिक। शीट को दीवार पर सपाट चिपकाएँ और फ़ोन स्थिर रखें",
); // NEW-HI

def(
  "HEIGHT_GROUND_UNSURE",
  "reason",
  "Second reading: the line where the wall meets the floor was not clear, so the ground line is not confirmed",
  "दूसरी जाँच: दीवार और फ़र्श के मिलने की रेखा साफ़ नहीं दिखी, इसलिए ज़मीन की रेखा की पुष्टि नहीं हुई",
); // NEW-HI

def(
  "HEIGHT_REREAD_DIFFERS",
  "reason",
  "The second reading of the recording differs by {diffCm:1} cm, more than the {maxCm:0} cm allowed for a green result",
  "रिकॉर्डिंग की दूसरी जाँच में {diffCm:1} cm का अंतर है, हरे नतीजे के लिए अनुमत {maxCm:0} cm से अधिक",
); // NEW-HI

def(
  "HEIGHT_PHONE_TURNED_LITTLE",
  "reason",
  "The phone was turned a little to one side: this changes the height by about {cm:1} cm. Point it straight at the wall",
  "फ़ोन थोड़ा एक तरफ़ मुड़ा था: इससे ऊँचाई लगभग {cm:1} cm बदलती है। उसे सीधे दीवार की ओर रखें",
); // NEW-HI

def(
  "HEIGHT_TURN_UNKNOWN",
  "reason",
  "It could not be seen whether the phone was turned to one side, which could change the height by up to about {cm:1} cm. Put the A4 sheet close beside the athlete",
  "यह नहीं दिखा कि फ़ोन एक तरफ़ मुड़ा था या नहीं, जिससे ऊँचाई लगभग {cm:1} cm तक बदल सकती है। A4 शीट को एथलीट के बिल्कुल पास लगाएँ",
); // NEW-HI

def(
  "HEIGHT_NEAR_EDGE",
  "reason",
  "The athlete stood near the edge of the picture, where the lens is less exact. Stand nearer the middle",
  "एथलीट तस्वीर के किनारे के पास था, जहाँ लेंस कम सटीक होता है। बीच के पास खड़े हों",
); // NEW-HI

def(
  "HEIGHT_SHEET_WRONG",
  "reject",
  "Not saved: the shape measured is not that of an A4 sheet, so the scale would be wrong. Fix a flat, whole A4 sheet upright on the wall and record again.",
  "सहेजा नहीं गया: मापी गई आकृति A4 शीट की नहीं है, इसलिए स्केल गलत होता। पूरी A4 शीट दीवार पर सपाट और सीधी चिपकाएँ और दोबारा रिकॉर्ड करें।",
); // NEW-HI

def(
  "HEIGHT_REREAD_MISMATCH",
  "reject",
  "Not saved: the second reading of the recording differs by {diffCm:1} cm, more than the {maxCm:0} cm allowed. Stand still against the wall and record again.",
  "सहेजा नहीं गया: रिकॉर्डिंग की दूसरी जाँच में {diffCm:1} cm का अंतर है, अनुमत {maxCm:0} cm से अधिक। दीवार से सटकर स्थिर खड़े रहें और दोबारा रिकॉर्ड करें।",
); // NEW-HI

def(
  "HEIGHT_PHONE_TURNED",
  "reject",
  "Not saved: the phone was turned to one side, which changes the height by about {cm:1} cm (at most {maxCm:0} cm). Point the phone straight at the wall, put the A4 sheet close beside the athlete, and record again.",
  "सहेजा नहीं गया: फ़ोन एक तरफ़ मुड़ा था, जिससे ऊँचाई लगभग {cm:1} cm बदलती है (अधिकतम {maxCm:0} cm)। फ़ोन को सीधे दीवार की ओर रखें, A4 शीट को एथलीट के पास लगाएँ और दोबारा रिकॉर्ड करें।",
); // NEW-HI

def(
  "SITREACH_NO_REFERENCE",
  "reason",
  "The athlete's height has not been measured, so the size is taken from a typical height for the age. Do the Height test first",
  "एथलीट की ऊँचाई नापी नहीं गई, इसलिए माप उम्र की सामान्य ऊँचाई से लिया गया। पहले ऊँचाई टेस्ट करें",
); // NEW-HI

def(
  "KNEE_OVER",
  "reason",
  "Knees at {kneeDeg:0}° (over {limit}°), flagged; the reps still counted",
  "घुटने {kneeDeg:0}° ({limit}° से अधिक, चिह्नित; सिट-अप गिने गए)",
);

def(
  "MANUAL_OVERRIDE",
  "reason",
  "Typed in by hand for a test the camera measures, so the result is amber",
  "कैमरे से मापे जाने वाले टेस्ट का मान हाथ से दर्ज किया गया, इसलिए नतीजा पीला है",
); // NEW-HI

def(
  "LEGACY_TEXT",
  "reason",
  "Saved by an earlier version of the app; its original wording is kept with the record",
  "ऐप के पुराने संस्करण में सहेजा गया; उसके मूल शब्द रिकॉर्ड के साथ रखे हैं",
); // NEW-HI

// ---- Parts of a sentence: why the torso was not read at the finish ----
def(
  "FINISH_WHY_NO_POSE",
  "part",
  "the pose AI was not read near the line (it may still have been loading, or the athlete was too small or hidden)",
  "लाइन के पास पोज़ AI पढ़ा नहीं गया (शायद अभी लोड हो रहा था, या एथलीट बहुत छोटा या छिपा था)",
); // NEW-HI

def(
  "FINISH_WHY_TOO_FEW",
  "part",
  "fewer than two usable pose frames near the line",
  "लाइन के पास दो से कम उपयोगी पोज़ फ़्रेम थे",
); // NEW-HI

// NEW-HI
def("FINISH_WHY_NO_CROSSING", "part", "the torso was not seen on both sides of the line", "धड़ लाइन के दोनों ओर नहीं दिखा");

def(
  "FINISH_WHY_GAP",
  "part",
  "the pose frames around the crossing were too far apart",
  "लाइन पार करने के आसपास के पोज़ फ़्रेम बहुत दूर-दूर थे",
); // NEW-HI

def(
  "FINISH_WHY_DISAGREE",
  "part",
  "the pose and the motion disagreed by more than half a second (the wrong person may have been followed)",
  "पोज़ और गति में आधे सेकंड से अधिक अंतर था (शायद गलत व्यक्ति को देखा गया)",
); // NEW-HI

def("FINISH_WHY_UNKNOWN", "part", "the pose AI could not be read", "पोज़ AI पढ़ा नहीं जा सका"); // NEW-HI

def("FOUL_2A", "part", "hands unclasped from neck/head", "हाथ गर्दन/सिर से हटे"); // NEW-HI

def(
  "FOUL_2B_PUSHOFF",
  "part",
  "pushed off the floor with the elbow during the rise",
  "उठते समय कोहनी से ज़मीन को धक्का दिया",
); // NEW-HI

def("FOUL_2B_PARTIAL", "part", "partial curl", "अधूरा कर्ल"); // NEW-HI

// (Old stored results carry FOUL_2B_KNEES; from the owner decision of 8 Dec the same check is INCOMPLETE_REP, not
// a rule foul.)
def("FOUL_2B_KNEES", "part", "elbows did not reach the knees", "कोहनी घुटनों तक नहीं पहुँची"); // NEW-HI

def("FOUL_2C", "part", "elbows did not return flat to the floor", "कोहनी ज़मीन पर सीधी वापस नहीं आई"); // NEW-HI

// ---- Methods: how a valid result was measured ----
def(
  "METHOD_HEIGHT_A4",
  "method",
  "Height: {h:1} cm (A4 marker scale, unvalidated) · Dist {distM:2} m · {frames} frames median",
  "ऊँचाई: {h:1} cm (A4 मार्कर स्केल, अप्रमाणित) · दूरी {distM:2} m · {frames} फ़्रेम की माध्यिका",
); // NEW-HI

def(
  "METHOD_HEIGHT_WALL",
  "method",
  "Height: {h:1} cm (wall reference, unvalidated) · Dist {distM:2} m · {frames} frames median",
  "ऊँचाई: {h:1} cm (दीवार संदर्भ, अप्रमाणित) · दूरी {distM:2} m · {frames} फ़्रेम की माध्यिका",
); // NEW-HI

def(
  "METHOD_HEIGHT_TAPE",
  "method",
  "Height: {h:1} cm (tape/person reference, unvalidated) · Dist {distM:2} m · {frames} frames median",
  "ऊँचाई: {h:1} cm (टेप/व्यक्ति संदर्भ, अप्रमाणित) · दूरी {distM:2} m · {frames} फ़्रेम की माध्यिका",
); // NEW-HI

def(
  "METHOD_HEIGHT_DISTANCE",
  "method",
  "Height: {h:1} cm (assumes camera distance, unvalidated) · Dist {distM:2} m · {frames} frames median",
  "ऊँचाई: {h:1} cm (कैमरे की दूरी मानकर, अप्रमाणित) · दूरी {distM:2} m · {frames} फ़्रेम की माध्यिका",
); // NEW-HI

def(
  "METHOD_SIT_REACH_RULER",
  "method",
  "Rung 1/2 Ruler · Held reach {score:1} cm (tape reading, 23 cm = heel line)",
  "रूलर स्केल · रोकी गई पहुँच {score:1} cm (टेप रीडिंग, 23 cm = एड़ी की रेखा)",
); // NEW-HI

def(
  "METHOD_SIT_REACH_SEGMENT",
  "method",
  "Rung 3 Segment Scale · Held reach {score:1} cm (tape reading, 23 cm = heel line)",
  "शरीर-खंड स्केल · रोकी गई पहुँच {score:1} cm (टेप रीडिंग, 23 cm = एड़ी की रेखा)",
); // NEW-HI

def(
  "METHOD_SPRINT_TORSO",
  "method",
  "AI motion timing · first movement → torso at the finish line · {frameMs:0} ms per frame",
  "AI गति टाइमिंग · पहली हरकत → फ़िनिश रेखा पर धड़ · {frameMs:0} ms प्रति फ़्रेम",
); // NEW-HI

def(
  "METHOD_SPRINT_MOTION",
  "method",
  "AI motion timing · first movement → motion centre at the finish line (torso not read) · {frameMs:0} ms per frame",
  "AI गति टाइमिंग · पहली हरकत → फ़िनिश रेखा पर गति का केंद्र (धड़ नहीं पढ़ा) · {frameMs:0} ms प्रति फ़्रेम",
); // NEW-HI

def(
  "METHOD_SHUTTLE_TORSO",
  "method",
  "AI motion timing · first movement → torso over the start line after 4 lengths · {frameMs:0} ms per frame",
  "AI गति टाइमिंग · पहली हरकत → 4 चरणों के बाद शुरुआती रेखा पर धड़ · {frameMs:0} ms प्रति फ़्रेम",
); // NEW-HI

def(
  "METHOD_SHUTTLE_MOTION",
  "method",
  "AI motion timing · first movement → motion centre over the start line after 4 lengths · {frameMs:0} ms per frame",
  "AI गति टाइमिंग · पहली हरकत → 4 चरणों के बाद शुरुआती रेखा पर गति का केंद्र · {frameMs:0} ms प्रति फ़्रेम",
); // NEW-HI

def(
  "METHOD_BALL",
  "method",
  "AI ball tracking · first ground contact {m:2} m from the line · scale from the marker at {refM} m",
  "AI गेंद ट्रैकिंग · ज़मीन से पहला संपर्क रेखा से {m:2} m · {refM} m पर मार्कर से स्केल",
); // NEW-HI

def(
  "METHOD_ENDURANCE",
  "method",
  "AI lap timing · {laps} crossings of the line over 800 m ({lapM} m laps) · {frameMs:0} ms per frame",
  "AI चक्कर टाइमिंग · 800 m में रेखा के {laps} बार पार ({lapM} m के चक्कर) · {frameMs:0} ms प्रति फ़्रेम",
); // NEW-HI

def(
  "METHOD_VJUMP",
  "method",
  "AI Reach Jump · jump reach − standing reach {jumpCm:1} cm · Ankle lift {ankleCm:1} cm · Flight {flightMs:0} ms",
  "AI रीच जंप · जंप रीच − स्टैंडिंग रीच {jumpCm:1} cm · टखने का उठाव {ankleCm:1} cm · हवा में {flightMs:0} ms",
); // NEW-HI

def(
  "METHOD_BJUMP",
  "method",
  "AI Broad Jump (Toe-to-Heel) · {jumpCm:1} cm · Two-foot lift +{liftCm:1} cm · Knee {kneeDeg:0}°",
  "AI ब्रॉड जंप (पंजे से एड़ी) · {jumpCm:1} cm · दोनों पैरों का उठाव +{liftCm:1} cm · घुटना {kneeDeg:0}°",
); // NEW-HI

def(
  "METHOD_SITUPS",
  "method",
  "AI State Machine ({windowSec}s window) · {counted}/{reps} valid reps · Knees {kneeDeg:0}°",
  "AI स्टेट मशीन ({windowSec} सेकंड की अवधि) · {counted}/{reps} मान्य सिट-अप · घुटने {kneeDeg:0}°",
); // NEW-HI

def("METHOD_MANUAL_ENTRY", "method", "Assessor Protocol Entry", "मूल्यांकनकर्ता द्वारा प्रोटोकॉल प्रविष्टि"); // NEW-HI

def("METHOD_MANUAL_OVERRIDE", "method", "Rung 5 Manual Override", "हाथ से बदला गया मान (अंतिम विकल्प)"); // NEW-HI

// ---- Audit lines: the detail behind a result ----
def(
  "AUDIT_HEIGHT",
  "audit",
  "Standing height {h:1} cm · Dist {distM:2} m · Body {bodyPx:0} px × {cmPerPx:4} cm/px · vertex: {vertex} · spread {spread:1} cm · build {build}",
  "सीधे खड़े होने की ऊँचाई {h:1} cm · दूरी {distM:2} m · शरीर {bodyPx:0} px × {cmPerPx:4} cm/px · शीर्ष: {vertex} · अंतर {spread:1} cm · बिल्ड {build}",
); // NEW-HI

def("AUDIT_HEIGHT_SCALE", "audit", "Scale from: {scale}", "स्केल का स्रोत: {scale}"); // NEW-HI

def(
  "AUDIT_HEIGHT_OFF_WALL",
  "audit",
  "Standing {cm:0} cm off the wall (corrected)",
  "दीवार से {cm:0} cm दूर खड़े (सुधारा गया)",
); // NEW-HI

def(
  "AUDIT_HEIGHT_POSTURE_UNVERIFIED",
  "audit",
  "Posture not verified (legs not in view)",
  "खड़े होने की जाँच नहीं हुई (पैर फ़्रेम में नहीं)",
); // NEW-HI

def(
  "AUDIT_SITREACH",
  "audit",
  "{score:1} cm (tape reading, 23 cm = heel line) · Excursion {excursion:1} cm · Hold {holdSec:2} s · Knee at least {kneeDeg:0}° PASS",
  "{score:1} cm (टेप रीडिंग, 23 cm = एड़ी की रेखा) · आगे की गति {excursion:1} cm · ठहराव {holdSec:2} s · घुटना कम से कम {kneeDeg:0}° ठीक",
); // NEW-HI

def(
  "AUDIT_TIMING_SPRINT",
  "audit",
  "{time:2} s · {frames} frames · {gaps} tracking gaps · start signal {ratio:1} times the noise",
  "{time:2} s · {frames} फ़्रेम · {gaps} ट्रैकिंग अंतराल · शुरुआत का संकेत शोर का {ratio:1} गुना",
); // NEW-HI

def(
  "AUDIT_TIMING_SHUTTLE",
  "audit",
  "Total {time:2} s · legs {legs:2: + } s · start signal {ratio:1} times the noise",
  "कुल {time:2} s · चरण {legs:2: + } s · शुरुआत का संकेत शोर का {ratio:1} गुना",
); // NEW-HI

def(
  "AUDIT_TIMING_RUN",
  "audit",
  "{time:mmss} · laps {lapTimes:mmss: · } · start signal {ratio:1} times the noise",
  "{time:mmss} · चक्कर {lapTimes:mmss: · } · शुरुआत का संकेत शोर का {ratio:1} गुना",
); // NEW-HI

def(
  "AUDIT_LANDING",
  "audit",
  "{m:2} m · {airPoints} tracked points in flight",
  "{m:2} m · उड़ान में {airPoints} ट्रैक किए बिंदु",
); // NEW-HI

def(
  "AUDIT_JUMP",
  "audit",
  "Jump #{n}: {jumpCm:1} cm (Ankles +{ankleCm:1} cm · Hips +{hipCm:1} cm · Shoulders +{shCm:1} cm · Airborne {flightMs:0} ms)",
  "जंप #{n}: {jumpCm:1} cm (टखने +{ankleCm:1} cm · कूल्हे +{hipCm:1} cm · कंधे +{shCm:1} cm · हवा में {flightMs:0} ms)",
); // NEW-HI

def(
  "AUDIT_BJUMP",
  "audit",
  "Valid two-foot jump: {jumpCm:1} cm (Toe to heel {toeHeelCm:1} cm · Body travel {travelCm:1} cm · Lift +{liftCm:1} cm · Landing spread {spreadCm:1} cm)",
  "मान्य दो-पैर की कूद: {jumpCm:1} cm (पंजे से एड़ी {toeHeelCm:1} cm · शरीर की चाल {travelCm:1} cm · उठाव +{liftCm:1} cm · उतरते समय पैरों का फैलाव {spreadCm:1} cm)",
); // NEW-HI

// NEW-HI
def("AUDIT_MANUAL", "audit", "The assessor entered {value} {unit}", "मूल्यांकनकर्ता ने {value} {unit} दर्ज किया");

// ---- Attempts and the assessor's retake (ruling C23; KHOJ: best of the permitted attempts). The reasons an
// assessor may give are listed in src/protocol/retake.js ----
def(
  "RETAKE_INTERRUPTED",
  "part",
  "Interrupted: someone or something got in the way",
  "बाधा: किसी व्यक्ति या वस्तु के कारण रुकावट आई",
); // NEW-HI

def(
  "RETAKE_EQUIPMENT",
  "part",
  "Equipment or marking fault (tape, line, scale, ball, stopwatch or mat)",
  "उपकरण या निशान में गड़बड़ी (टेप, रेखा, स्केल, गेंद, स्टॉपवॉच या मैट)",
); // NEW-HI

def(
  "RETAKE_CAPTURE",
  "part",
  "Recording problem: the athlete was not in view or the phone moved",
  "रिकॉर्डिंग की समस्या: एथलीट फ्रेम में नहीं था या फ़ोन हिल गया",
); // NEW-HI

def(
  "RETAKE_SIGNAL",
  "part",
  "The athlete did not hear or understand the start signal or the instruction",
  "एथलीट ने शुरू का संकेत या निर्देश सुना या समझा नहीं",
); // NEW-HI

def("RETAKE_ENTRY", "part", "A reading was misread or mistyped", "रीडिंग ग़लत पढ़ी या ग़लत दर्ज हुई"); // NEW-HI

// NEW-HI
def("RETAKE_OTHER", "part", "Another reason, in the assessor's judgement", "अन्य कारण, मूल्यांकनकर्ता के निर्णय से");

def(
  "AUDIT_RETAKE",
  "audit",
  "Attempt {n} set aside by the assessor: retake, not a fair opportunity ({why:code})",
  "प्रयास {n} मूल्यांकनकर्ता ने अलग रखा: दोबारा लें, निष्पक्ष अवसर नहीं मिला ({why:code})",
); // NEW-HI

def(
  "AUDIT_REPLACES",
  "audit",
  "Attempt {n} replaces attempt {replaces} (retake: {why:code})",
  "प्रयास {n} प्रयास {replaces} की जगह लेता है (दोबारा लिया: {why:code})",
); // NEW-HI

def(
  "ATTEMPT_RETAKEN",
  "reason",
  "Set aside: retake, not a fair opportunity ({why:code})",
  "अलग रखा गया: दोबारा लें, निष्पक्ष अवसर नहीं मिला ({why:code})",
); // NEW-HI

def(
  "AUDIT_SUPERSEDED",
  "audit",
  "Reading {n} ({value} {unit}, {at}) was replaced by the later reading {by}",
  "रीडिंग {n} ({value} {unit}, {at}) की जगह बाद की रीडिंग {by} ने ली",
); // NEW-HI

def(
  "ATTEMPT_SUPERSEDED",
  "reason",
  "Replaced by a later reading: the latest valid reading stands",
  "बाद की रीडिंग ने जगह ली: नवीनतम मान्य रीडिंग ही मान्य है",
); // NEW-HI

def(
  "ATTEMPT_EARLIER",
  "reason",
  "From an earlier assessment: kept, not counted in this one",
  "पहले के मूल्यांकन से: रखा गया, इसमें गिना नहीं गया",
); // NEW-HI

def(
  "ATTEMPT_NOT_COUNTED",
  "reason",
  "Not counted: only the first {permitted} attempts count",
  "गिना नहीं गया: केवल पहले {permitted} प्रयास गिने जाते हैं",
); // NEW-HI

def(
  "RETAKE_PENDING",
  "reject",
  "Attempt {n} was set aside as a retake and no new attempt has been recorded yet",
  "प्रयास {n} दोबारा लेने के लिए अलग रखा गया और नया प्रयास अभी दर्ज नहीं हुआ",
); // NEW-HI

def(
  "ATTEMPTS_LEGACY_RECOUNT",
  "reason",
  "Recounted from the first {permitted} of {recorded} recorded attempts (best was {was}, now {now}); an older version let more attempts count",
  "दर्ज {recorded} प्रयासों में से पहले {permitted} से दोबारा गिना गया (पहले {was}, अब {now}); पुराने संस्करण में अधिक प्रयास गिने जाते थे",
); // NEW-HI

def(
  "REP_VALID",
  "audit",
  "Rep #{n}: valid · flat {flatDeg:0}° → curl {curlDeg:0}° (knee {kneeDeg:0}°)",
  "रेप #{n}: मान्य · सीधा {flatDeg:0}° → कर्ल {curlDeg:0}° (घुटना {kneeDeg:0}°)",
); // NEW-HI

def(
  "REP_VALID_KNEE_OVER",
  "audit",
  "Rep #{n}: valid · flat {flatDeg:0}° → curl {curlDeg:0}° (knee {kneeDeg:0}°, over {limit}°)",
  "रेप #{n}: मान्य · सीधा {flatDeg:0}° → कर्ल {curlDeg:0}° (घुटना {kneeDeg:0}°, {limit}° से अधिक)",
); // NEW-HI

def(
  "REP_FOUL",
  "audit",
  "Rep #{n}: foul (rule {rule}): {fouls:code: · }",
  "रेप #{n}: फाउल (नियम {rule}): {fouls:code: · }",
); // NEW-HI

def(
  "REP_IN_PROGRESS",
  "audit",
  "Rep #{n}: not counted, still in progress when the time ended",
  "रेप #{n}: गिना नहीं गया, समय खत्म होने पर चल रहा था",
); // NEW-HI

def(
  "FINISH_FROM_POSE",
  "audit",
  "Finish read from the torso midpoint with the pose AI ({poseFrames} pose frames; {deltaMs:0} ms from the motion estimate)",
  "फ़िनिश पोज़ AI से धड़ के मध्य बिंदु से पढ़ा गया ({poseFrames} पोज़ फ़्रेम; गति के अनुमान से {deltaMs:0} ms का अंतर)",
); // NEW-HI

// ---- Rejections: the attempt gave no result ----
// NEW-HI
def("TOO_CLOSE", "reject", "Too close to the camera. Move the phone back a little.", "कैमरे के बहुत पास। फ़ोन थोड़ा पीछे करें।");

// NEW-HI
def("TOO_FAR", "reject", "Too far from the camera. Move the phone closer.", "कैमरे से बहुत दूर। फ़ोन पास रखें।");

def("POSTURE_NOT_DETECTED", "reject", "Required posture not detected.", "आवश्यक पोस्चर नहीं मिला।");

// ---- Posture gates: the attempt was stopped because the posture check never passed (the guidance the assessor
// saw, kept as it was) ----
def(
  "GATE_A4_MARKER",
  "reject",
  "The A4 sheet was not set. Set the A4 sheet on the camera screen, then record again.",
  "A4 शीट सेट नहीं थी। कैमरा स्क्रीन पर A4 शीट सेट करें, फिर दोबारा रिकॉर्ड करें।",
); // NEW-HI

def(
  "GATE_STEP_INTO_VIEW_MARK",
  "reject",
  "Stand next to your wall reference mark with your head and shoulders clearly visible.",
  "दीवार के निशान के पास खड़े हों ताकि सिर और कंधे साफ़ दिखें।",
);

def(
  "GATE_STEP_INTO_VIEW_BODY",
  "reject",
  "The whole body, from the top of the head to the heels, must be in the picture.",
  "सिर के ऊपर से एड़ी तक पूरा शरीर तस्वीर में होना चाहिए।",
); // NEW-HI

// NEW-HI
def("GATE_FACE_CAMERA", "reject", "Stand facing the camera, shoulders square.", "कैमरे की ओर मुँह करके, कंधे सीधे रखकर खड़े हों।");

def(
  "GATE_NOT_UPRIGHT",
  "reject",
  "Stand up straight with the knees straight and the heels against the wall.",
  "घुटने सीधे और एड़ियाँ दीवार से सटाकर सीधे खड़े हों।",
); // NEW-HI

def(
  "GATE_HEAD_CUT_OFF",
  "reject",
  "The top of the head was out of the picture. Move the phone back or tilt it up a little.",
  "सिर का ऊपरी हिस्सा तस्वीर से बाहर था। फ़ोन पीछे करें या थोड़ा ऊपर झुकाएँ।",
); // NEW-HI

def(
  "GATE_HOLD_STILL",
  "reject",
  "The student moved. Stand still against the wall until the reading is taken.",
  "विद्यार्थी हिल गया। रीडिंग पूरी होने तक दीवार से सटकर स्थिर खड़े रहें।",
); // NEW-HI

def(
  "GATE_WALL_MARK_MOVED_PHOTO",
  "reject",
  "A saved reference photo is in use, and it needs a YELLOW sticky note the camera can find live; a white sheet or the room was mistaken for it. Fix: tap 'Clear' on the saved photo, then '1-Tap Wall Mark' and tap the 150 cm line in the live picture (any colour works).",
  "सहेजी गई संदर्भ फ़ोटो उपयोग में है, जिसके लिए कैमरे को लाइव में पीला स्टिकी नोट दिखना चाहिए; सफ़ेद शीट या कमरे को गलती से नोट समझा गया। उपाय: सहेजी फ़ोटो पर 'Clear' दबाएँ, फिर '1-Tap Wall Mark' दबाकर लाइव तस्वीर में 150 cm रेखा पर टैप करें (कोई भी रंग चलेगा)।",
);

def(
  "GATE_WALL_MARK_MOVED",
  "reject",
  "The note seen now is not where the saved reference says it should be (the phone moved, or this is not the note). Tap '1-Tap Wall Mark' on the note, or retake the reference photo from this phone position.",
  "अभी दिख रहा नोट सहेजे गए संदर्भ की जगह पर नहीं है (फ़ोन हिला है या यह नोट नहीं है)। नोट पर '1-Tap Wall Mark' दबाएँ, या इसी स्थिति से संदर्भ फ़ोटो दोबारा लें।",
);

def(
  "GATE_PHONE_MOVED_MARK",
  "reject",
  "The phone was moved or turned after the wall mark was set, so the saved mark no longer matches this view. Put the phone back, or tap '1-Tap Wall Mark' on the note again.",
  "निशान सेट करने के बाद फ़ोन हिला या घुमाया गया, इसलिए सहेजा निशान इस दृश्य से मेल नहीं खाता। फ़ोन वापस रखें, या नोट पर फिर से '1-Tap Wall Mark' दबाएँ।",
);

def(
  "GATE_MARK_NOT_CONFIRMED",
  "reject",
  "The saved wall mark is only used while the camera can see it. Keep the note in view, or tap '1-Tap Wall Mark' on it in the live picture.",
  "सहेजा गया निशान तभी इस्तेमाल होता है जब कैमरा उसे देख सके। नोट को फ्रेम में रखें, या लाइव तस्वीर में उस पर '1-Tap Wall Mark' दबाएँ।",
);

def(
  "GATE_STAND_AT_MARK",
  "reject",
  "⏸ Timer paused while reaching for the phone (stand tall with your back against the wall next to the 150 cm mark!",
  "⏸ फ़ोन छूते समय टाइमर रुका है) 150 सेमी निशान के पास दीवार से पीठ सटाकर सीधे खड़े हों!",
);

def(
  "GATE_HEIGHT_OUT_OF_RANGE",
  "reject",
  "The wall mark gives {cm:0} cm, which is not a plausible height. Check that the note really is at {markCm} cm (measure with a tape) and set the mark again.",
  "दीवार का निशान {cm:0} सेमी दे रहा है, जो संभव ऊँचाई नहीं है। जाँचें कि नोट सच में {markCm} सेमी पर है (टेप से नापें) और निशान फिर से सेट करें।",
);

def(
  "GATE_FEET_BLOCKED",
  "reject",
  "The feet were hidden. Move anything in front of the feet, or move the phone so the heels are seen.",
  "पैर छिपे हुए थे। पैरों के सामने की चीज़ हटाएँ, या फ़ोन ऐसे रखें कि एड़ियाँ दिखें।",
); // NEW-HI

def(
  "GATE_FEET_CUT_OFF",
  "reject",
  "The feet were out of the picture. Move the phone back a little.",
  "पैर तस्वीर से बाहर थे। फ़ोन थोड़ा पीछे करें।",
); // NEW-HI

def(
  "GATE_LOOK_AHEAD",
  "reject",
  "The chin was up or down. The student must look straight ahead with the chin level.",
  "ठुड्डी ऊपर या नीचे थी। विद्यार्थी सीधे सामने देखे और ठुड्डी सीधी रखे।",
); // NEW-HI

// NEW-HI
def("GATE_LEANING", "reject", "Stand straight with the weight on both feet.", "दोनों पैरों पर वज़न रखकर सीधे खड़े हों।");

def(
  "GATE_SITREACH_SIDE_PROFILE",
  "reject",
  "Camera at your side: shoulder, hip, knee, ankle, toes and hands visible.",
  "कैमरा बगल में रखें: कंधा, कूल्हा, घुटना, टखना और हाथ दिखें।",
);

def("GATE_HANDS_NOT_VISIBLE", "reject", "Keep your reaching hands visible in frame.", "अपने हाथ फ्रेम में रखें।");

def(
  "GATE_NOT_SEATED",
  "reject",
  "Wrong posture/exercise: Sit flat on the floor with legs extended horizontally!",
  "ज़मीन पर बैठकर पैर सीधे फैलाएँ (खड़े होने पर अमान्य)।",
);

def(
  "GATE_LYING_FLAT",
  "reject",
  "Sit upright with legs extended forward for Sit & Reach.",
  "सिट एंड रीच के लिए बैठकर आगे झुकें।",
);

def(
  "GATE_FULL_BODY",
  "reject",
  "Shoulders, hips, knees and ankles must stay clearly in frame.",
  "कंधे, कूल्हे, घुटने और टखने फ्रेम में रहें।",
);

def(
  "GATE_FULL_BODY_SIDE",
  "reject",
  "Stand sideways (90° side profile) so shoulder, hip, knee and ankle stay clearly inside the frame.",
  "कैमरे के सामने बगल से (90° साइड प्रोफ़ाइल) खड़े हों ताकि कंधा, कूल्हा, घुटना और टखना साफ़ दिखें।",
);

def(
  "GATE_BJ_NOT_UPRIGHT",
  "reject",
  "Standing Broad Jump starts from an upright two-foot standing posture.",
  "स्टैंडिंग ब्रॉड जंप सीधे खड़े होकर दोनों पैरों से किया जाता है।",
);

def(
  "GATE_TURN_SIDEWAYS",
  "reject",
  "You are facing the camera! Turn 90° sideways so you jump across the screen (left-to-right or right-to-left).",
  "आप कैमरे की ओर मुँह करके खड़े हैं! 90° बगल की ओर मुड़ें ताकि आप स्क्रीन के एक तरफ़ से दूसरी तरफ़ कूद सकें।",
);

def(
  "GATE_NO_PERSON_NOTE",
  "reject",
  "✅ 150.0 cm wall note detected! Stand next to the note so your head is visible.",
  "✅ 150.0 सेमी निशान मिल गया! नोट के पास खड़े हों।",
);

def("GATE_NO_PERSON", "reject", "No one was seen. Step into the picture.", "कोई नहीं दिखा। तस्वीर में आएँ।"); // NEW-HI

def("GATE_MULTIPLE_PEOPLE", "reject", "Only the athlete may be in the frame.", "फ्रेम में केवल एथलीट रहे।");

def(
  "GATE_SITUP_SIDE_PROFILE",
  "reject",
  "Lie side-on to the camera: shoulder, hip, bent knees, and ankles must all be visible.",
  "कैमरे की ओर बगल से लेटें: कंधा, कूल्हा, मुड़े घुटने और टखने साफ़ दिखने चाहिए।",
); // NEW-HI

def(
  "GATE_SITUP_STANDING",
  "reject",
  "Sit-Ups must be performed lying on the floor with knees bent (standing/vertical posture is rejected).",
  "सिट-अप्स ज़मीन पर पीठ के बल लेटकर घुटने मोड़कर करें (खड़े होना अमान्य है)।",
); // NEW-HI

def(
  "HEIGHT_NO_READING",
  "reject",
  "No height reading in this recording: the body was seen but no height could be measured from it (the head top or the scale was not found in any frame). Stand against the wall, fully in view with the head clear, and measure again. This is a recording problem, not an attempt",
  "इस रिकॉर्डिंग में ऊँचाई की कोई रीडिंग नहीं मिली: शरीर दिखा पर किसी फ़्रेम से ऊँचाई नापी नहीं जा सकी (सिर का ऊपरी भाग या स्केल नहीं मिला)। दीवार से सटकर, पूरे दिखते हुए और सिर खुला रखकर फिर से नापें। यह रिकॉर्डिंग की समस्या है, प्रयास नहीं गिना जाएगा",
); // NEW-HI

def(
  "HEIGHT_UNSTEADY",
  "reject",
  "The readings changed by {spread:2} cm, more than the {maxCm:1} cm allowed. Stand still against the wall and record again.",
  "रीडिंग {spread:2} सेमी बदली, जो अनुमत {maxCm:1} सेमी से ज़्यादा है। दीवार से सटकर स्थिर खड़े रहें और दोबारा रिकॉर्ड करें।",
); // NEW-HI

def(
  "SITREACH_NO_REACH",
  "reject",
  "Sitting upright without reaching: Bend your torso forward (≤78°) and slide both hands past your knees toward your toes.",
  "बिना झुके बैठे हैं: कमर से आगे झुकें और दोनों हाथों को घुटनों से आगे पंजों की ओर बढ़ाएँ।",
);

def(
  "SITREACH_SITTING_STILL",
  "reject",
  "No forward reach movement detected (less than {minCm:1} cm). Start seated, slide your hands forward along the scale, and hold your maximum reach for 1–2s.",
  "आगे झुकने की गति नहीं मिली ({minCm:1} सेमी से कम)। बैठकर हाथों को आगे पंजों की ओर बढ़ाएँ और 1–2 सेकंड रोकें।",
);

def(
  "SITREACH_HOLD_NOT_HELD",
  "reject",
  "SAI rule: reach forward smoothly and hold your farthest reach steady for 2 seconds. No steady 2-second hold was found (bouncing, or moving the whole time).",
  "SAI नियम: धीरे आगे झुकें और सबसे दूर की पहुँच को 2 सेकंड स्थिर रखें। 2 सेकंड का स्थिर ठहराव नहीं मिला (झटका, या लगातार हिलना)।",
  { foul: true },
);

def(
  "SITREACH_KNEES",
  "reject",
  "Attempt nullified: Knees bent or lifted off the floor during reach ({kneeDeg:0}°, must stay flat ≥165°).",
  "फाउल: पहुँचते समय घुटने मुड़ गए या ज़मीन से उठ गए ({kneeDeg:0}°, ≥165° आवश्यक)।",
  { foul: true },
);

def(
  "SITREACH_UNEVEN_REACH",
  "reject",
  "SAI Rule Foul: Both hands must be placed on top of each other or side-by-side (hand offset {offsetCm:1} cm > 5 cm).",
  "SAI नियम उल्लंघन: दोनों हाथ एक-दूसरे के ऊपर या बराबर में होने चाहिए (हाथों का अंतर {offsetCm:1} cm, 5 cm से अधिक)।",
  { foul: true },
); // NEW-HI

// ---- Sit and Reach, KHOJ Test 3 (job sitreach). A rule check that cannot be done is amber with a *_UNVERIFIED
// reason; a clear violation is a rejection that counts as an attempt (foul: true here is the code's own flag; the
// attempts job decides technical versus athlete foul by code). ----
def(
  "SITREACH_FINGERTIPS_NOT_ALIGNED",
  "reject",
  "SAI Rule Foul: the fingertips of the two hands must be aligned, one hand over the other or side by side (the fingertips are {offsetCm:1} cm apart, more than {maxCm:1} cm).",
  "SAI नियम उल्लंघन: दोनों हाथों की उँगलियों के सिरे एक सीध में हों, एक हाथ दूसरे के ऊपर या बराबर में ({offsetCm:1} cm का अंतर, {maxCm:1} cm से अधिक)।",
  { foul: true },
); // NEW-HI

def(
  "SITREACH_PALMS_NOT_DOWN",
  "reject",
  "SAI Rule Foul: the palms must face downwards (the hand is on its edge: tilt {tilt:2}, limit {limit:2}).",
  "SAI नियम उल्लंघन: हथेलियाँ नीचे की ओर हों (हाथ किनारे पर है: झुकाव {tilt:2}, सीमा {limit:2})।",
  { foul: true },
); // NEW-HI

def(
  "SITREACH_TOES_NOT_UP",
  "reject",
  "SAI Rule Foul: the toes must point upwards and the feet stay fixed (the foot is only {deg:0} degrees above the floor, at least {minDeg:0} needed).",
  "SAI नियम उल्लंघन: पंजे ऊपर की ओर रहें और पैर स्थिर रहें (पैर फ़र्श से केवल {deg:0} डिग्री ऊपर है, कम से कम {minDeg:0} चाहिए)।",
  { foul: true },
); // NEW-HI

def(
  "SITREACH_HEELS_TOO_WIDE",
  "reject",
  "SAI Rule Foul: the heels must be about 30 cm apart (they are at least {gapCm:0} cm apart in the picture, over {maxCm:0} cm).",
  "SAI नियम उल्लंघन: एड़ियाँ लगभग 30 cm दूर हों (तस्वीर में कम से कम {gapCm:0} cm दूर हैं, {maxCm:0} cm से अधिक)।",
  { foul: true },
); // NEW-HI

def(
  "SITREACH_BOUNCING",
  "reject",
  "SAI Rule Foul: bouncing is not permitted. Reach forward slowly and hold ({cycles:0} bounces seen, {minCycles:0} or more is a foul).",
  "SAI नियम उल्लंघन: झटके देना मान्य नहीं। धीरे आगे बढ़ें और रुकें ({cycles:0} झटके दिखे, {minCycles:0} या अधिक फाउल है)।",
  { foul: true },
); // NEW-HI

def(
  "SITREACH_JERKY",
  "reject",
  "SAI Rule Foul: no sudden forward movement. The reach moved at {speed:0} cm/s, over the {maxSpeed:0} cm/s allowed.",
  "SAI नियम उल्लंघन: अचानक आगे की गति मान्य नहीं। पहुँच {speed:0} cm/s से बढ़ी, अनुमत {maxSpeed:0} cm/s से अधिक।",
  { foul: true },
); // NEW-HI

def(
  "SITREACH_HANDS_UNVERIFIED",
  "reason",
  "The two hands and their fingertips could not be seen together in enough frames ({seen:pct}% of the hold, {minShare:pct}% needed), so one hand over the other, or side by side, with the fingertips aligned, is not verified and the result is amber",
  "दोनों हाथ और उनकी उँगलियों के सिरे पर्याप्त फ़्रेम में साथ नहीं दिखे (ठहराव का {seen:pct}%, {minShare:pct}% चाहिए), इसलिए हाथ एक के ऊपर एक या बराबर में और उँगलियाँ एक सीध में, यह जाँचा नहीं गया और नतीजा पीला है",
); // NEW-HI

def(
  "SITREACH_PALMS_UNVERIFIED",
  "reason",
  "Palms facing downwards is not verified (hand tilt {tilt:2} against the {okMax:2} that reads as palm down; a dash means the hand was not seen well enough), so the result is amber",
  "हथेलियाँ नीचे की ओर हैं, यह जाँचा नहीं गया (हाथ का झुकाव {tilt:2}, हथेली नीचे के लिए {okMax:2} चाहिए; – का अर्थ है हाथ ठीक से नहीं दिखा), इसलिए नतीजा पीला है",
); // NEW-HI

def(
  "SITREACH_TOES_UNVERIFIED",
  "reason",
  "Toes pointing upwards is not verified (the foot stood {deg:0} degrees above the floor, {minDeg:0} needed; a dash means the heel or toe was not seen well enough), so the result is amber",
  "पंजे ऊपर की ओर हैं, यह जाँचा नहीं गया (पैर फ़र्श से {deg:0} डिग्री ऊपर था, {minDeg:0} चाहिए; – का अर्थ है एड़ी या पंजा ठीक से नहीं दिखा), इसलिए नतीजा पीला है",
); // NEW-HI

def(
  "SITREACH_KNEE_DIP",
  "reason",
  "A knee read bent ({kneeDeg:0}°, under {minDeg:0}°) for {share:pct}% of the frames: not long enough to count as bent knees, so the attempt stands, but the result is amber, check the recording",
  "एक घुटना {share:pct}% फ़्रेम में मुड़ा दिखा ({kneeDeg:0}°, {minDeg:0}° से कम): घुटने मुड़े मानने के लिए यह पर्याप्त देर नहीं था, इसलिए प्रयास मान्य है, पर नतीजा पीला है, रिकॉर्डिंग जाँचें",
); // NEW-HI

def(
  "SITREACH_KNEE_UNVERIFIED",
  "reason",
  "The other knee could not be seen in enough frames ({seen:pct}% of the hold, {minShare:pct}% needed), so both knees being straight is not verified and the result is amber",
  "दूसरा घुटना पर्याप्त फ़्रेम में नहीं दिखा (ठहराव का {seen:pct}%, {minShare:pct}% चाहिए), इसलिए दोनों घुटने सीधे हैं, यह जाँचा नहीं गया और नतीजा पीला है",
); // NEW-HI

def(
  "SITREACH_V_HEEL_GAP_UNVERIFIED",
  "reason",
  "The V position and the heel gap of about {targetCm:0} cm cannot be checked from a side view (the gap seen in the picture is {gapCm:0} cm; a dash means the second heel was not seen), so the result is amber unless the assessor confirms the set-up",
  "बगल के दृश्य से V स्थिति और लगभग {targetCm:0} cm की एड़ी की दूरी नहीं जाँची जा सकती (तस्वीर में दूरी {gapCm:0} cm; – का अर्थ है दूसरी एड़ी नहीं दिखी), इसलिए नतीजा पीला है जब तक मूल्यांकनकर्ता सेट-अप की पुष्टि न करे",
); // NEW-HI

def(
  "SITREACH_HEEL_LINE_UNVERIFIED",
  "reason",
  "The heel and toe could not be seen in enough frames ({seen:pct}% of the hold, {minShare:pct}% needed), so the heel line, where 23 cm is read, is taken from the ankle and the result is amber",
  "एड़ी और पंजा पर्याप्त फ़्रेम में नहीं दिखे (ठहराव का {seen:pct}%, {minShare:pct}% चाहिए), इसलिए एड़ी की रेखा (जहाँ 23 cm पढ़ा जाता है) टखने से ली गई और नतीजा पीला है",
); // NEW-HI

def(
  "SITREACH_MOTION_UNVERIFIED",
  "reason",
  "The recording ran at {fps:1} frames a second, under the {minFps:0} needed to tell a bounce or a sudden movement, so slow movement is not verified and the result is amber",
  "रिकॉर्डिंग {fps:1} फ़्रेम प्रति सेकंड पर चली, झटके या अचानक गति पहचानने के लिए {minFps:0} चाहिए, इसलिए धीमी गति जाँची नहीं गई और नतीजा पीला है",
); // NEW-HI

def(
  "SITREACH_ABOVE_TAPE_END",
  "reason",
  "The fingertips read {cm:1} cm, past the 53 cm end of the scale, so {maxCm:0} cm is recorded and the result is amber",
  "उँगलियों का माप {cm:1} cm आया, जो स्केल के 53 cm सिरे से आगे है, इसलिए {maxCm:0} cm दर्ज हुआ और नतीजा पीला है",
); // NEW-HI

def(
  "SITREACH_BELOW_TAPE_START",
  "reason",
  "The fingertips read {cm:1} cm, below the {minCm:0} cm start of the scale: the scale is not set up as the handbook says, so the reading is kept as it was and the result is amber",
  "उँगलियों का माप {cm:1} cm आया, जो स्केल की {minCm:0} cm शुरुआत से नीचे है: स्केल हैंडबुक के अनुसार नहीं लगा, इसलिए माप जैसा था वैसा रखा गया और नतीजा पीला है",
); // NEW-HI

def(
  "SITREACH_ZERO_MARK_CHANGED",
  "reason",
  "The tape mark on the heel line was set to {markCm:1} cm, not the handbook's {handbookCm:0} cm, so the reading is amber",
  "एड़ी की रेखा पर टेप का निशान {markCm:1} cm रखा गया, हैंडबुक का {handbookCm:0} cm नहीं, इसलिए माप पीला है",
); // NEW-HI

def(
  "SITREACH_STAND_NOT_READ",
  "reject",
  "The standing picture could not be read, so there is no size. Stand facing the phone, head to feet in the picture, and record again.",
  "खड़े होने की तस्वीर पढ़ी नहीं जा सकी, इसलिए माप नहीं है। फ़ोन की ओर मुँह करके खड़े हों, सिर से पैर तक तस्वीर में, और फिर रिकॉर्ड करें।",
); // NEW-HI

def(
  "SITREACH_SIT_NOT_READ",
  "reject",
  "The sitting picture could not be read. Sit facing the phone with straight legs, all of you in the picture, and record again.",
  "बैठने की तस्वीर पढ़ी नहीं जा सकी। फ़ोन की ओर मुँह करके पैर सीधे रखकर बैठें, पूरा शरीर तस्वीर में, और फिर रिकॉर्ड करें।",
); // NEW-HI

def(
  "SITREACH_HEELS_NOT_READ",
  "reject",
  "The heels could not be seen. Bare feet, hands on the thighs, nothing in front of the feet, then record again.",
  "एड़ियाँ नहीं दिखीं। नंगे पैर, हाथ जाँघों पर, पैरों के आगे कुछ न हो, फिर रिकॉर्ड करें।",
); // NEW-HI

def(
  "SITREACH_HAND_NOT_READ",
  "reject",
  "The fingertips could not be seen on the floor. Both hands between the feet, fingertips on the floor, then record again.",
  "उँगलियों के सिरे फ़र्श पर नहीं दिखे। दोनों हाथ पैरों के बीच, उँगलियाँ फ़र्श पर, फिर रिकॉर्ड करें।",
); // NEW-HI

def(
  "SITREACH_PHONE_MOVED",
  "reject",
  "The phone moved between the pictures. Put it firmly on its stand and record again, starting with standing.",
  "तस्वीरों के बीच फ़ोन हिल गया। उसे स्टैंड पर पक्का रखें और खड़े होने से फिर शुरू करें।",
); // NEW-HI

def(
  "SITREACH_TURNED",
  "reject",
  "The feet were turned away from the phone. Sit straight towards it, both soles facing the phone, and record again.",
  "पैर फ़ोन से घूमे हुए थे। ठीक उसकी ओर बैठें, दोनों तलवे फ़ोन की ओर, और फिर रिकॉर्ड करें।",
); // NEW-HI

def(
  "SITREACH_PICTURES_DIFFER",
  "reason",
  "The app read the hold several times and the answers were {cm:1} cm apart (up to {maxCm:0} cm is fine), so the score is not certain. Record again and hold still",
  "ऐप ने रुकने को कई बार पढ़ा और उत्तरों में {cm:1} cm का अंतर था ({maxCm:0} cm तक ठीक है), इसलिए अंक पक्का नहीं है। फिर से रिकॉर्ड करें और स्थिर रहें",
); // NEW-HI

def(
  "SITREACH_HANDS_UNEVEN",
  "reason",
  "One hand was {cm:1} cm ahead of the other, more than {maxCm:0} cm. Keep the fingertips together",
  "एक हाथ दूसरे से {cm:1} cm आगे था, {maxCm:0} cm से अधिक। उँगलियों के सिरे साथ रखें",
); // NEW-HI

def(
  "SITREACH_HEELS_WIDE",
  "reason",
  "The heels were {gapCm:0} cm apart, the rule is about {targetCm:0} cm",
  "एड़ियाँ {gapCm:0} cm दूर थीं, नियम लगभग {targetCm:0} cm है",
); // NEW-HI

def(
  "SITREACH_NOT_WATCHED",
  "reason",
  "Nobody confirmed that the knees stay straight and the shoes are off. Tick the box before recording",
  "किसी ने पुष्टि नहीं की कि घुटने सीधे रहे और जूते उतरे थे। रिकॉर्डिंग से पहले बॉक्स पर टिक करें",
); // NEW-HI

def(
  "AUDIT_SITREACH_WATCHED",
  "audit",
  "Straight knees, bare feet and the V position were watched by the assessor, not read from the pictures",
  "सीधे घुटने, नंगे पैर और V स्थिति मूल्यांकनकर्ता ने देखी, तस्वीरों से नहीं पढ़ी गई",
); // NEW-HI

def(
  "SITREACH_FEET_MOVED",
  "reason",
  "The heels were read {cm:1} cm away from where they were before the reach (up to {maxCm:0} cm is fine). Keep the feet in one place and record again",
  "एड़ियाँ पहुँचने से पहले की जगह से {cm:1} cm दूर पढ़ी गईं ({maxCm:0} cm तक ठीक है)। पैर एक जगह रखें और फिर से रिकॉर्ड करें",
); // NEW-HI

def(
  "METHOD_SIT_REACH_PICTURE",
  "method",
  "Read from the pictures, sized by the athlete's height · {score:1} cm (23 cm = heel line)",
  "तस्वीरों से पढ़ा, माप एथलीट की ऊँचाई से · {score:1} cm (23 cm = एड़ी की रेखा)",
); // NEW-HI

def(
  "AUDIT_SITREACH_PICTURE",
  "audit",
  "{score:1} cm (23 cm = heel line) · fingertips {cm:1} cm from the heel line · heels {gapCm:0} cm apart · held {holdSec:1} s",
  "{score:1} cm (23 cm = एड़ी की रेखा) · उँगलियाँ एड़ी की रेखा से {cm:1} cm · एड़ियाँ {gapCm:0} cm दूर · {holdSec:1} s रुके",
); // NEW-HI

def(
  "AUDIT_SITREACH_CHECKS",
  "audit",
  "Checks · foot {footDeg:0}° above the floor · heel gap seen {heelGapCm:0} cm · fingertips {fingertipCm:1} cm apart · palm tilt {palmTilt:2} · bounces {bounceCycles:0} · fastest forward {peakSpeed:0} cm/s",
  "जाँच · पैर फ़र्श से {footDeg:0}° ऊपर · एड़ियों की दिखी दूरी {heelGapCm:0} cm · उँगलियों का अंतर {fingertipCm:1} cm · हथेली का झुकाव {palmTilt:2} · झटके {bounceCycles:0} · सबसे तेज़ आगे की गति {peakSpeed:0} cm/s",
); // NEW-HI

def(
  "AUDIT_SITREACH_SETUP_CONFIRMED",
  "audit",
  "The V position and the heel gap of about 30 cm were confirmed by the assessor, not read from the video",
  "V स्थिति और लगभग 30 cm की एड़ी की दूरी मूल्यांकनकर्ता ने पुष्टि की, वीडियो से नहीं पढ़ी गई",
); // NEW-HI

def(
  "LINES_NOT_SET_SPRINT",
  "reject",
  "Tap the start line and the finish line on the video before recording. They must be 30 m apart.",
  "रिकॉर्डिंग से पहले वीडियो पर शुरुआती और फ़िनिश रेखा पर टैप करें। दोनों 30 मीटर दूर हों।",
);

def(
  "LINES_NOT_SET_SHUTTLE",
  "reject",
  "Tap the start line and the far line on the video before recording. They must be 10 m apart.",
  "रिकॉर्डिंग से पहले वीडियो पर शुरुआती रेखा और दूर की रेखा पर टैप करें। दोनों 10 मीटर दूर हों।",
);

def(
  "LINES_NOT_SET_BALL",
  "reject",
  "Tap the throw line and the marker on the ground in the video, and choose the marker distance, before recording.",
  "रिकॉर्डिंग से पहले वीडियो में ज़मीन पर थ्रो रेखा और मार्कर पर टैप करें और मार्कर की दूरी चुनें।",
);

def(
  "LINES_NOT_SET_RUN",
  "reject",
  "Tap the line on the video and choose the lap length before recording.",
  "रिकॉर्डिंग से पहले वीडियो पर रेखा पर टैप करें और चक्कर की लंबाई चुनें।",
);

def(
  "RECORDING_TOO_SHORT_SPRINT",
  "reject",
  "Recording too short. Keep recording until the athlete has crossed the finish line.",
  "रिकॉर्डिंग बहुत छोटी। एथलीट के फ़िनिश रेखा पार करने तक रिकॉर्डिंग जारी रखें।",
);

def(
  "RECORDING_TOO_SHORT_SHUTTLE",
  "reject",
  "Recording too short. Keep recording until the athlete has crossed the start line on the fourth run.",
  "रिकॉर्डिंग बहुत छोटी। चौथी दौड़ में एथलीट के शुरुआती रेखा पार करने तक रिकॉर्डिंग जारी रखें।",
);

def(
  "RECORDING_TOO_SHORT_BALL",
  "reject",
  "Recording too short. Keep recording until the ball has landed.",
  "रिकॉर्डिंग बहुत छोटी। गेंद के गिरने तक रिकॉर्डिंग जारी रखें।",
);

def(
  "RECORDING_TOO_SHORT_RUN",
  "reject",
  "Recording too short. Keep recording until the athlete has finished the last lap.",
  "रिकॉर्डिंग बहुत छोटी। अंतिम चक्कर पूरा होने तक रिकॉर्डिंग जारी रखें।",
);

def(
  "PHONE_NOT_STEADY",
  "reject",
  "Phone moved: the phone was not steady before the start. Hold the phone still (or rest it on something steady) and record again.",
  "फ़ोन हिला: शुरू से पहले फ़ोन स्थिर नहीं था। स्थिर पकड़कर (या किसी सहारे पर टिकाकर) फिर रिकॉर्ड करें।",
); // NEW-HI

def(
  "SCENE_CHANGED",
  "reject",
  "Phone or lighting changed: the scene changed before the throw. Hold the phone still (or rest it on something steady), keep the lane clear and record again.",
  "फ़ोन या रोशनी बदली: थ्रो से पहले दृश्य बदल गया। फ़ोन स्थिर पकड़ें, लेन खाली रखें और फिर रिकॉर्ड करें।",
);

def(
  "NO_START",
  "reject",
  "Start not detected: no movement was seen at the start line. The athlete stands still behind the start line, then runs after recording begins. Keep the start line in view.",
  "शुरुआत नहीं मिली: शुरुआती रेखा पर कोई हरकत नहीं दिखी। एथलीट रेखा के पीछे स्थिर खड़ा हो और रिकॉर्डिंग शुरू होने के बाद दौड़े। शुरुआती रेखा फ्रेम में रखें।",
); // NEW-HI

def(
  "NO_FINISH",
  "reject",
  "Finish line not crossed: the athlete's torso was not seen reaching the finish line. Keep the finish line in view and record until the athlete is past it.",
  "फ़िनिश रेखा पार नहीं हुई: एथलीट का धड़ फ़िनिश रेखा तक पहुँचता नहीं दिखा। फ़िनिश रेखा फ्रेम में रखें और एथलीट के पार जाने तक रिकॉर्ड करें।",
);

def(
  "SHUTTLE_TURNS",
  "reject",
  "Only {lengths} of 4 lengths seen. The course must be covered four times: out, back, out, then back over the start line. Keep both lines in view and make sure the athlete reaches the far line each time.",
  "4 में से केवल {lengths} चरण दिखे। कोर्स चार बार पूरा होना चाहिए: जाना, लौटना, जाना, फिर शुरुआती रेखा के पार लौटना। दोनों रेखाएँ फ्रेम में रखें और एथलीट हर बार दूर की रेखा तक पहुँचे।",
);

def(
  "TIME_NOT_REALISTIC",
  "reject",
  "Time not realistic: the measured time was {time:2} s. Check that the two lines are {lineM} m apart and that only the athlete moved.",
  "समय यथार्थ नहीं: मापा गया समय {time:2} s था। जाँचें कि दोनों रेखाएँ {lineM} मीटर दूर हैं और केवल एथलीट हिला।",
); // NEW-HI

def(
  "TIME_NOT_REALISTIC_RUN",
  "reject",
  "Time not realistic: the measured time was {time:mmss}. Check the lap length, that the line is the start and finish line, and that only the athlete moved.",
  "समय यथार्थ नहीं: मापा गया समय {time:mmss} था। चक्कर की लंबाई, कि रेखा शुरुआती और फ़िनिश रेखा है, और केवल एथलीट हिला, यह जाँचें।",
); // NEW-HI

def(
  "BALL_NOT_SEEN",
  "reject",
  "Ball not seen in flight: the ball was not tracked beyond 1.2 m from the line. Make sure the camera sees the whole flight and landing, the ball stands out from the ground and sky, and nobody else moves in the lane.",
  "उड़ान में गेंद नहीं दिखी: गेंद रेखा से 1.2 मी के आगे ट्रैक नहीं हुई। कैमरे को पूरी उड़ान और गिरने की जगह दिखे, गेंद ज़मीन और आसमान से अलग दिखे, और लेन में कोई और न हिले।",
);

def(
  "BALL_NO_LANDING",
  "reject",
  "Landing not seen: the ball was followed in the air but its first contact with the ground was not seen. Keep the landing area in view and make sure the marker and line are tapped on the ground.",
  "गिरने की जगह नहीं दिखी: गेंद हवा में दिखी पर ज़मीन से पहला संपर्क नहीं दिखा। गिरने की जगह फ्रेम में रखें और रेखा तथा मार्कर ज़मीन पर टैप किए हों।",
);

def(
  "BALL_DISTANCE_NOT_REALISTIC",
  "reject",
  "Distance not realistic: the distance read was {m:2} m. Check the height of this athlete and that the phone stands still, then record the throw again.",
  "दूरी यथार्थ नहीं: पढ़ी गई दूरी {m:2} m थी। इस एथलीट की ऊँचाई जाँचें और यह कि फ़ोन स्थिर खड़ा है, फिर थ्रो दोबारा रिकॉर्ड करें।",
); // NEW-HI

def(
  "RUN_LAPS_SEEN",
  "reject",
  "{seen} of {laps} laps seen: the athlete was seen crossing the line {seen} time(s) after the start, {laps} are needed for 800 m. Keep the line in view and record until the athlete finishes (the recording stops itself at 17 minutes).",
  "{laps} में से {seen} चक्कर दिखे: एथलीट शुरुआत के बाद रेखा {seen} बार पार करता दिखा, 800 मीटर के लिए {laps} चाहिए। रेखा फ्रेम में रखें और एथलीट के पूरा करने तक रिकॉर्ड करें (17 मिनट पर रिकॉर्डिंग अपने आप रुकती है)।",
);

def(
  "VJ_PHONE_MOVED",
  "reject",
  "The phone moved: the whole picture moved because the phone was tilted or touched during the recording, which looks like a jump. Keep the phone fixed on a stand and do not touch it after pressing Start.",
  "फ़ोन हिला: रिकॉर्डिंग के दौरान फ़ोन झुका या छुआ गया, इसलिए पूरी तस्वीर हिली जो कूद जैसी दिखती है। फ़ोन को स्टैंड पर स्थिर रखें और Start के बाद उसे न छुएँ।",
); // NEW-HI

def(
  "VJ_MOVED_TOWARD_CAMERA",
  "reject",
  "Moved toward or away from the camera: your size in the picture changed between before and after the movement, so you walked toward or away from the camera rather than jumping on the spot. Stand still in place, then jump straight up.",
  "कैमरे की ओर या दूर गए: हरकत से पहले और बाद में तस्वीर में आपका आकार बदला, यानी आप एक जगह कूदने के बजाय कैमरे की ओर या दूर चले। एक जगह स्थिर खड़े हों, फिर सीधा ऊपर कूदें।",
);

def(
  "VJ_NO_TAKEOFF",
  "reject",
  "No jump take-off seen: a jump starts by bending the knees (the hips go down) just before leaving the ground. That was not seen, so this was not counted as a jump. Bend your knees, then jump straight up.",
  "कूदने की शुरुआत नहीं दिखी: कूद ज़मीन छोड़ने से ठीक पहले घुटने मोड़ने (कूल्हे नीचे जाने) से शुरू होती है। यह नहीं दिखा, इसलिए इसे कूद नहीं माना गया। घुटने मोड़ें, फिर सीधा ऊपर कूदें।",
);

def(
  "VJ_RUNUP",
  "reject",
  "SAI Rule Foul: Standing Vertical Jump must be performed straight up from a stationary two-foot stance (no horizontal run-up or broad jump).",
  "SAI नियम उल्लंघन: एक स्थान पर स्थिर खड़े होकर सीधा ऊपर कूदें (आगे की ओर कूदना अमान्य है)।",
  { foul: true },
);

def(
  "VJ_NO_STANDING_REACH",
  "reject",
  "Standing reach not recorded: before jumping, stand side-on to the phone, raise one arm fully and hold it still through 3, 2, 1 with both heels down. That is line 1. Then jump with the hand up.",
  "स्टैंडिंग रीच दर्ज नहीं हुई: कूदने से पहले फ़ोन के बगल से खड़े होकर एक हाथ पूरा ऊपर उठाएँ और दोनों एड़ियाँ ज़मीन पर रखकर 3, 2, 1 तक स्थिर रहें। यही रेखा 1 है। फिर हाथ ऊपर रखकर कूदें।",
);

def(
  "VJ_TIP_NOT_VISIBLE",
  "reject",
  "Fingertip not visible at the top of the jump: keep the reaching hand in view and stretched overhead at the top of the jump so the jump reach can be read.",
  "कूद के शिखर पर उँगली दिखाई नहीं दी: कूद के शिखर पर पहुँचने वाला हाथ फ्रेम में और सिर के ऊपर रखें ताकि जंप रीच पढ़ी जा सके।",
);

def(
  "VJ_REACH_NOT_ABOVE",
  "reject",
  "Jump reach not above standing reach: the fingertip did not rise above the standing reach. Reach up as high as you can at the top of the jump.",
  "जंप रीच स्टैंडिंग रीच से ऊपर नहीं: उँगली स्टैंडिंग रीच से ऊपर नहीं गई। कूद के शिखर पर जितना ऊँचा हो सके पहुँचें।",
);

def(
  "VJ_NO_JUMP",
  "reject",
  "No vertical jump detected: stand still on your spot for 1s, jump straight up with both feet, and land on the same spot.",
  "कोई वर्टिकल जंप नहीं मिली: एक स्थान पर 1 सेकंड स्थिर खड़े रहें, दोनों पैरों से सीधा ऊपर कूदें और उसी स्थान पर उतरें।",
);

def(
  "BJ_NO_HORIZONTAL",
  "reject",
  "No horizontal jump ({cm:1} cm, under 25 cm): stand still on both feet, bend your knees, and jump forward horizontally across the frame.",
  "आगे की ओर कूद नहीं मिली ({cm:1} cm, 25 cm से कम): दोनों पैरों पर स्थिर खड़े हों, घुटने मोड़ें और आगे की ओर कूदें।",
); // NEW-HI

def(
  "BJ_WALKUP",
  "reject",
  "SAI Rule Foul: Stand stationary behind the take-off line before jumping, no walk-up or run-up permitted ({cm:0} cm walked).",
  "SAI नियम उल्लंघन: कूदने से पहले टेक-ऑफ लाइन के पीछे स्थिर खड़े रहें (चलकर या दौड़कर कूदना अमान्य है) ({cm:0} cm चले)।",
  { foul: true },
); // NEW-HI

def(
  "BJ_TWO_FOOT",
  "reject",
  "SAI Rule Foul: You must take off and land with BOTH feet together (foot separation {sepCm:0} cm, vertical lift {liftCm:1} cm).",
  "SAI नियम उल्लंघन: दोनों पैरों से एक साथ कूदें और दोनों पैरों पर उतरें (पैरों का फैलाव {sepCm:0} cm, उठाव {liftCm:1} cm)।",
  { foul: true },
); // NEW-HI

def(
  "BJ_STEPPED_BACK",
  "reject",
  "SAI Rule Foul: Do not fall or step backward after landing! Hold your two-foot landing steady ({cm:0} cm back).",
  "SAI नियम उल्लंघन: उतरने के बाद पीछे न हटें! दोनों पैरों पर संतुलन बनाए रखें ({cm:0} cm पीछे)।",
  { foul: true },
); // NEW-HI

// ---- Standing Broad Jump take-off line and Standing Vertical Jump heels (job jumps, KHOJ Tests 4 and 5) ---- A
// check that cannot be done is amber with a reason (never a silent pass); only a clear toe over the line is a
// rejection, and a foul.
def(
  "BJ_TOE_OVER_LINE",
  "reject",
  "SAI Rule Foul: your toe was {cm:1} cm over the take-off line at take-off. Stand with both toes behind the line, then jump.",
  "SAI नियम उल्लंघन: कूदते समय आपका पंजा टेक-ऑफ़ रेखा से {cm:1} cm आगे था। दोनों पंजे रेखा के पीछे रखकर खड़े हों, फिर कूदें।",
  { foul: true },
); // NEW-HI

def(
  "TAKEOFF_LINE_NOT_SET",
  "reason",
  "The take-off line was not set on the screen, so the distance is measured from the athlete's lead toe, not from the line, and a toe over the line cannot be checked: the result is amber",
  "टेक-ऑफ़ रेखा स्क्रीन पर तय नहीं की गई, इसलिए दूरी रेखा से नहीं बल्कि एथलीट के आगे वाले पंजे से मापी गई और रेखा के आगे पंजा होने की जाँच नहीं हो सकी: नतीजा पीला है",
); // NEW-HI

def(
  "TAKEOFF_LINE_UNVERIFIED",
  "reason",
  "The take-off line cannot be trusted (the phone moved since the line was set, the picture could not be compared, or the line is far from the athlete), so the distance is measured from the athlete's lead toe and a toe over the line is not checked: the result is amber",
  "टेक-ऑफ़ रेखा पर भरोसा नहीं किया जा सकता (रेखा तय करने के बाद फ़ोन हिला, तस्वीर की तुलना नहीं हो सकी, या रेखा एथलीट से बहुत दूर है), इसलिए दूरी आगे वाले पंजे से मापी गई और रेखा के आगे पंजा होने की जाँच नहीं हुई: नतीजा पीला है",
); // NEW-HI

def(
  "BJ_TOE_NEAR_LINE",
  "reason",
  "The lead toe was {cm:1} cm over the take-off line, within the {tolCm:1} cm that the pose reading can be wrong by, so a foul cannot be told from a reading error: the result is amber, check the recording",
  "आगे वाला पंजा टेक-ऑफ़ रेखा से {cm:1} cm आगे था, यह {tolCm:1} cm की उस सीमा के भीतर है जितनी पोज़ रीडिंग गलत हो सकती है, इसलिए फाउल और रीडिंग की गलती में फ़र्क नहीं किया जा सकता: नतीजा पीला है, रिकॉर्डिंग जाँचें",
); // NEW-HI

def(
  "BJ_TOE_OVER_UNSURE",
  "reason",
  "The lead toe read {cm:1} cm over the take-off line at take-off, but not in enough of the frames before take-off to be sure it was more than the {tolCm:1} cm that the pose reading can be wrong by (a foul needs three quarters of them), so it is not rejected: the result is amber, check the recording",
  "आगे वाला पंजा टेक-ऑफ़ रेखा से {cm:1} cm आगे दिखा, पर कूदने से पहले के इतने फ्रेमों में नहीं कि पक्का हो सके कि यह पोज़ रीडिंग की {tolCm:1} cm की संभावित गलती से अधिक था (फाउल के लिए तीन-चौथाई फ्रेम चाहिए), इसलिए अस्वीकार नहीं किया गया: नतीजा पीला है, रिकॉर्डिंग जाँचें",
); // NEW-HI

def(
  "BJ_FAR_TOE_OVER_LINE",
  "reason",
  "The toe of the foot further from the camera reads {cm:1} cm over the take-off line. That foot is further from the lens, so its toe can read over the line when the camera is not square to the line; only the toe nearer the camera counts for a foul, so this is not rejected: the result is amber, check the recording",
  "कैमरे से दूर वाले पैर का पंजा टेक-ऑफ़ रेखा से {cm:1} cm आगे दिख रहा है। वह पैर लेंस से दूर है, इसलिए कैमरा रेखा के सीधा न होने पर उसका पंजा रेखा के आगे दिख सकता है; फाउल केवल कैमरे के पास वाले पंजे पर तय होता है, इसलिए इसे अस्वीकार नहीं किया गया: नतीजा पीला है, रिकॉर्डिंग देखें",
); // NEW-HI

def(
  "BJ_TOE_NOT_SEEN",
  "reason",
  "The toe of the foot nearer the camera was not seen before take-off, so whether it was over the line cannot be checked: the result is amber",
  "कूदने से पहले कैमरे के पास वाले पैर का पंजा दिखाई नहीं दिया, इसलिए रेखा के आगे पंजा होने की जाँच नहीं हो सकी: नतीजा पीला है",
); // NEW-HI

def(
  "BJ_HEEL_NOT_SEEN",
  "reason",
  "The heels were not seen at landing, so the ankle stood in for the heel and the distance is only approximate: the result is amber",
  "उतरते समय एड़ियाँ दिखाई नहीं दीं, इसलिए एड़ी की जगह टखना लिया गया और दूरी केवल अनुमानित है: नतीजा पीला है",
); // NEW-HI

def(
  "BJ_STEPBACK_UNSURE",
  "reason",
  "After landing the rear ankle read {cm:1} cm back of where it landed for part of the next 1.5 seconds. That is under the limit for a foul, so it is not rejected, but a step back cannot be ruled out: the result is amber, check the recording",
  "उतरने के बाद अगले 1.5 सेकंड के कुछ हिस्से में पिछला टखना जहाँ उतरा था उससे {cm:1} cm पीछे दिखा। यह फाउल की सीमा से कम है, इसलिए अस्वीकार नहीं किया गया, पर पीछे हटने की संभावना से इनकार नहीं किया जा सकता: नतीजा पीला है, रिकॉर्डिंग जाँचें",
); // NEW-HI

def(
  "BJ_WALKUP_UNSURE",
  "reason",
  "Just before take-off the ankle read {cm:1} cm forward of its take-off place for part of the last 1.5 seconds. That is under the limit for a walk-up foul, so it is not rejected, but a step before the jump cannot be ruled out: the result is amber, check the recording",
  "कूदने से ठीक पहले के 1.5 सेकंड के कुछ हिस्से में टखना अपनी टेक-ऑफ़ जगह से {cm:1} cm आगे दिखा। यह चलकर कूदने के फाउल की सीमा से कम है, इसलिए अस्वीकार नहीं किया गया, पर कूदने से पहले कदम रखने की संभावना से इनकार नहीं किया जा सकता: नतीजा पीला है, रिकॉर्डिंग जाँचें",
); // NEW-HI

def(
  "BJ_SCALE_BODY_DISAGREE",
  "reason",
  "The scale from the A4 sheet and the scale from the athlete's height (measured in the Height test, against their height in the picture while standing still) differ by {pct:0} %, more than the limit. The sheet may not be an A4 sheet, may not stand in the lane, or the phone moved: the result is amber, check the setup",
  "A4 शीट से मिला स्केल और एथलीट की ऊँचाई से मिला स्केल (ऊँचाई टेस्ट में मापी, स्थिर खड़े होने पर तस्वीर में ऊँचाई से) {pct:0} % अलग हैं, सीमा से अधिक। शीट A4 न हो, लेन में न खड़ी हो, या फ़ोन हिला हो सकता है: नतीजा एम्बर है, सेटअप जाँचें",
); // NEW-HI

def(
  "BJ_SCALE_HEIGHT_MISSING",
  "reason",
  "The scale is set to the athlete's height, but no height measured by the camera in this session, with the athlete standing still in the lane, was found. Another scale was used: the result is amber. Measure the height first, or switch the scale to A4",
  "स्केल एथलीट की ऊँचाई पर है, पर इस सत्र में कैमरे से मापी ऊँचाई, लेन में स्थिर खड़े एथलीट के साथ, नहीं मिली। दूसरा स्केल लगा: नतीजा एम्बर है। पहले ऊँचाई मापें, या स्केल A4 पर बदलें",
); // NEW-HI

def(
  "BJ_SCALE_HEIGHT_AMBER",
  "reason",
  "The scale comes from the athlete's height, and that Height result was amber: this result is amber too",
  "स्केल एथलीट की ऊँचाई से है, और वह ऊँचाई का नतीजा एम्बर था: यह नतीजा भी एम्बर है",
); // NEW-HI

def(
  "BJ_GROUND_DISAGREE",
  "reason",
  "The ground line from the athlete's feet and the bottom of the A4 sheet differ by {pct:1} % of the picture height, more than the limit. The sheet may not stand in the lane: the result is amber, check the setup",
  "एथलीट के पैरों से मिली ज़मीन की रेखा और A4 शीट का निचला किनारा तस्वीर की ऊँचाई के {pct:1} % से अलग हैं, सीमा से अधिक। शीट लेन में न खड़ी हो सकती है: नतीजा एम्बर है, सेटअप जाँचें",
); // NEW-HI

def(
  "BJ_CAMERA_TILTED",
  "reason",
  "The phone was tilted {deg:1} degrees up or down, more than the {maxDeg} degrees allowed for a green result: point it more level",
  "फ़ोन ऊपर या नीचे {deg:1} डिग्री झुका था, हरे नतीजे के लिए अनुमत {maxDeg} डिग्री से अधिक: इसे और सीधा रखें",
); // NEW-HI

def(
  "BJ_CAMERA_ROLLED",
  "reason",
  "The phone leaned {deg:1} degrees to one side, more than the {maxDeg} degrees allowed for a green result: level it on the stand",
  "फ़ोन एक तरफ़ {deg:1} डिग्री झुका था, हरे नतीजे के लिए अनुमत {maxDeg} डिग्री से अधिक: इसे स्टैंड पर सीधा करें",
); // NEW-HI

def(
  "BJ_CAMERA_NOT_SQUARE",
  "reason",
  "The camera was turned {deg:1} degrees from square to the lane (read from the take-off tape), more than the {maxDeg} degrees allowed for a green result: turn the stand so the tape points straight away from the camera",
  "कैमरा लेन के समकोण से {deg:1} डिग्री घूमा था (टेक-ऑफ़ टेप से पढ़ा), हरे नतीजे के लिए अनुमत {maxDeg} डिग्री से अधिक: स्टैंड घुमाएँ ताकि टेप कैमरे से सीधा दूर जाए",
); // NEW-HI

def(
  "BJ_LANDING_SPREAD_UNSURE",
  "reason",
  "After landing and settling, the two ankles read {cm:1} cm apart. That can be a one-foot-ahead landing or the pose model guessing the hidden ankle, so it is not rejected, but a landing on two feet cannot be confirmed: the result is amber, check the recording",
  "उतरने और संभलने के बाद दोनों टखने {cm:1} cm दूर दिखे। यह एक पैर आगे रखकर उतरना या छिपे टखने का पोज़ मॉडल द्वारा अनुमान हो सकता है, इसलिए अस्वीकार नहीं किया गया, पर दोनों पैरों पर उतरने की पुष्टि नहीं हो सकी: नतीजा पीला है, रिकॉर्डिंग जाँचें",
); // NEW-HI

def(
  "BJ_FEET_NOT_READ",
  "reject",
  "The app could not see the edges of the feet clearly at the start or at the landing, so nothing was measured. Next time: more light, shoes in another colour than the floor, and nobody else near the feet",
  "ऐप शुरू में या उतरते समय पैरों के किनारे साफ़ नहीं देख सका, इसलिए कुछ नापा नहीं गया। अगली बार: ज़्यादा रोशनी, फ़र्श से अलग रंग के जूते, और पैरों के पास कोई और न हो",
); // NEW-HI

def(
  "BJ_STILL_NOT_READ",
  "reject",
  "The app found no moment with still feet right before the jump and right after the landing, so nothing was measured. Next time: stand still for 2 seconds, jump, then stay where you land without a step until the phone says done",
  "ऐप को कूद से ठीक पहले और उतरने के ठीक बाद पैरों के स्थिर रहने का पल नहीं मिला, इसलिए कुछ नापा नहीं गया। अगली बार: 2 सेकंड स्थिर खड़े रहें, कूदें, फिर जहाँ उतरें वहीं बिना कदम बढ़ाए रुकें जब तक फ़ोन हो गया न कहे",
); // NEW-HI

def(
  "BJ_SIZE_NOT_READ",
  "reject",
  "The app could not see the athlete from head to feet while standing, and the centimetres come from that. Nothing was measured. Next time: stand straight and side-on, head and both feet in the picture",
  "खड़े रहते समय एथलीट सिर से पैर तक नहीं दिखा, और सेंटीमीटर उसी से मिलते हैं। कुछ नापा नहीं गया। अगली बार: बगल से सीधे खड़े हों, सिर और दोनों पैर तस्वीर में",
); // NEW-HI

def(
  "BJ_ROOM_NOT_READ",
  "reject",
  "The phone moved during the jump, or the room behind the athlete is too plain to check that it did not. Nothing was measured. Next time: put the phone on a steady stand, do not touch it, and choose a place where the floor or wall shows some detail",
  "कूद के दौरान फ़ोन हिला, या एथलीट के पीछे की जगह इतनी सादी है कि यह जाँचा नहीं जा सका। कुछ नापा नहीं गया। अगली बार: फ़ोन को स्थिर स्टैंड पर रखें, उसे न छुएँ, और ऐसी जगह चुनें जहाँ फ़र्श या दीवार पर कुछ दिखे",
); // NEW-HI

def(
  "BJ_CLIP_NOT_READ",
  "reject",
  "The recording could not be read, so nothing was measured. Record the jump again",
  "रिकॉर्डिंग पढ़ी नहीं जा सकी, इसलिए कुछ नापा नहीं गया। कूद फिर से रिकॉर्ड करें",
); // NEW-HI

def(
  "BJ_PHONE_LOW",
  "reason",
  "The phone stood only about {cm:0} cm above the floor. From so low the floor is seen too flat to place the feet exactly. Next time: put the phone about 1 m high",
  "फ़ोन फ़र्श से केवल लगभग {cm:0} सेमी ऊपर था। इतने नीचे से फ़र्श इतना चपटा दिखता है कि पैरों की जगह ठीक से तय नहीं होती। अगली बार: फ़ोन लगभग 1 मीटर ऊँचा रखें",
); // NEW-HI

def(
  "BJ_PHONE_MOVED",
  "reason",
  "The phone moved between the start and the landing. The app corrected for it, but not surely enough. Next time: use a steady stand and do not touch the phone after pressing the red button",
  "शुरू और उतरने के बीच फ़ोन हिला। ऐप ने इसे ठीक किया, पर पूरे भरोसे से नहीं। अगली बार: स्थिर स्टैंड लगाएँ और लाल बटन दबाने के बाद फ़ोन को न छुएँ",
); // NEW-HI

def(
  "BJ_LEAN_WRONG",
  "reason",
  "The athlete looks {cm:0} cm taller at the landing than at the start, so the lean of the phone was not read correctly and the distance may be wrong. Next time: level the phone on the stand and do not touch it",
  "उतरने पर एथलीट शुरू से {cm:0} सेमी लंबा दिखता है, इसलिए फ़ोन का झुकाव ठीक नहीं पढ़ा गया और दूरी ग़लत हो सकती है। अगली बार: फ़ोन को स्टैंड पर सीधा करें और उसे न छुएँ",
); // NEW-HI

def(
  "BJ_PICTURES_DIFFER",
  "reason",
  "Several pictures of the same jump give distances up to {cm:1} cm apart, so the feet were not still or not clearly seen. Check both lines on the picture. Next time: keep the feet still before the jump and after the landing",
  "एक ही कूद की कई तस्वीरें {cm:1} सेमी तक अलग दूरी देती हैं, यानी पैर स्थिर नहीं थे या साफ़ नहीं दिखे। तस्वीर पर दोनों रेखाएँ जाँचें। अगली बार: कूद से पहले और उतरने के बाद पैर स्थिर रखें",
); // NEW-HI

def(
  "BJ_FELL_BACK",
  "reason",
  "After the landing the seat or a hand was close to the floor. If the athlete fell backward, this attempt does not count: look at the recording. Next time: land on both feet with the arms forward and stay standing",
  "उतरने के बाद शरीर का पिछला हिस्सा या हाथ फ़र्श के पास था। अगर एथलीट पीछे गिरा, तो यह प्रयास नहीं गिना जाता: रिकॉर्डिंग देखें। अगली बार: बाँहें आगे रखकर दोनों पैरों पर उतरें और खड़े रहें",
); // NEW-HI

def(
  "BJ_LINE1_FAR",
  "reason",
  "Line 1 lies {cm:0} cm from where the body model sees the toes, so it may be on a shadow or on something else. Check line 1 on the picture. Next time: stand still side-on, toes clear of shadows, bags and other shoes",
  "रेखा 1 उस जगह से {cm:0} सेमी दूर है जहाँ बॉडी मॉडल को पंजे दिखते हैं, इसलिए वह छाया या किसी और चीज़ पर हो सकती है। तस्वीर पर रेखा 1 जाँचें। अगली बार: बगल से स्थिर खड़े हों, पंजों के पास छाया, बैग या दूसरे जूते न हों",
); // NEW-HI

def(
  "BJ_LINE1_NEAR",
  "reason",
  "Line 1 lies {cm:0} cm from where the body model sees the toes. That is allowed, but not close: check line 1 on the picture. Next time: stand still side-on, toes clear of shadows, bags and other shoes",
  "रेखा 1 उस जगह से {cm:0} सेमी दूर है जहाँ बॉडी मॉडल को पंजे दिखते हैं। यह सीमा में है, पर पास नहीं: तस्वीर पर रेखा 1 जाँचें। अगली बार: बगल से स्थिर खड़े हों, पंजों के पास छाया, बैग या दूसरे जूते न हों",
); // NEW-HI

def(
  "BJ_LINE2_FAR",
  "reason",
  "Line 2 lies {cm:0} cm from where the body model sees the heels, so it may be on a shadow or on something else. Check line 2 on the picture. Next time: land side-on and stay there, heels clear of trousers and shadows",
  "रेखा 2 उस जगह से {cm:0} सेमी दूर है जहाँ बॉडी मॉडल को एड़ियाँ दिखती हैं, इसलिए वह छाया या किसी और चीज़ पर हो सकती है। तस्वीर पर रेखा 2 जाँचें। अगली बार: बगल से उतरें और वहीं रुकें, एड़ियाँ पैंट और छाया से साफ़ दिखें",
); // NEW-HI

def(
  "BJ_LINE2_NEAR",
  "reason",
  "Line 2 lies {cm:0} cm from where the body model sees the heels. That is allowed, but not close: check line 2 on the picture. Next time: land side-on and stay there, heels clear of trousers and shadows",
  "रेखा 2 उस जगह से {cm:0} सेमी दूर है जहाँ बॉडी मॉडल को एड़ियाँ दिखती हैं। यह सीमा में है, पर पास नहीं: तस्वीर पर रेखा 2 जाँचें। अगली बार: बगल से उतरें और वहीं रुकें, एड़ियाँ पैंट और छाया से साफ़ दिखें",
); // NEW-HI

def(
  "VJ_HEELS_RAISED",
  "reject",
  "Heels raised at the standing reach: the heels were {cm:1} cm above the toes, over the {maxCm:1} cm allowed. Keep heels down for the standing reach, then jump. This is a recording problem, not an attempt",
  "स्टैंडिंग रीच पर एड़ियाँ उठी थीं: एड़ियाँ पंजों से {cm:1} cm ऊपर थीं, अनुमत {maxCm:1} cm से अधिक। स्टैंडिंग रीच के दौरान एड़ियाँ ज़मीन पर रखें, फिर कूदें। यह रिकॉर्डिंग की समस्या है, प्रयास नहीं गिना जाएगा",
); // NEW-HI

def(
  "VJ_HEELS_NOT_SEEN",
  "reason",
  "The heels were not seen at line 1, so the app could not check that they stayed down. Next time: keep both feet fully in the picture, in good light",
  "रेखा 1 पर एड़ियाँ दिखाई नहीं दीं, इसलिए ऐप नहीं जाँच सका कि वे ज़मीन पर रहीं। अगली बार: दोनों पैर पूरे तस्वीर में रखें, अच्छी रोशनी में",
); // NEW-HI

def(
  "VJ_SHAKE_CORRECTED",
  "reason",
  "The phone shook by {px:0} px during the standing reach or the jump. The shake was taken out of the measurement using the picture, so the jump is scored, but the result is amber. Put the phone on a heavy, steady surface",
  "स्टैंडिंग रीच या कूद के दौरान फ़ोन {px:0} px हिला। हिलने को तस्वीर से हटाकर नापा गया, इसलिए कूद गिनी गई, पर नतीजा एम्बर है। फ़ोन को भारी, स्थिर सतह पर रखें",
);

def(
  "VJ_ARM_NOT_VERIFIED",
  "reason",
  "The elbow of the raised arm was not seen at line 1, so the app could not check that the arm was fully stretched. Next time: raise the arm nearer to the phone and keep it clear of the head",
  "रेखा 1 पर उठे हाथ की कोहनी दिखाई नहीं दी, इसलिए ऐप नहीं जाँच सका कि हाथ पूरा तना था। अगली बार: फ़ोन की ओर वाला हाथ उठाएँ और उसे सिर से ढकने न दें",
); // NEW-HI

def(
  "VJ_NO_DIP_SEEN",
  "reason",
  "No knee bend was seen before the jump. The handbook does not require one, so the jump is scored, but the result is amber because the take-off could not be checked as a jump from the spot",
  "कूदने से पहले घुटने झुकते नहीं दिखे। हैंडबुक में इसकी शर्त नहीं है, इसलिए कूद गिनी गई है, पर नतीजा पीला है क्योंकि जगह से कूदना जाँचा नहीं जा सका",
); // NEW-HI

def(
  "VJ_STANDING_REACH_UNSURE",
  "reason",
  "The hand was not held still long enough for line 1, so line 1 was read from the steadiest part. Next time: keep the raised hand still through the whole 3, 2, 1 before jumping",
  "रेखा 1 के लिए हाथ काफ़ी देर स्थिर नहीं रहा, इसलिए रेखा 1 सबसे स्थिर हिस्से से पढ़ी गई। अगली बार: कूदने से पहले पूरे 3, 2, 1 तक उठा हाथ स्थिर रखें",
); // NEW-HI

def(
  "VJ_SIZE_CHANGED_UNSURE",
  "reason",
  "Your size in the picture changed by {pct:1} percent between before and after the jump, so you may have moved a little toward or away from the camera. The jump is scored, but the result is amber",
  "कूदने से पहले और बाद में तस्वीर में आपका आकार {pct:1} प्रतिशत बदला, यानी आप कैमरे की ओर या दूर थोड़ा खिसके हो सकते हैं। कूद गिनी गई है, पर नतीजा पीला है",
); // NEW-HI

def(
  "BALL_GRAVITY_DIFFERS",
  "reason",
  "The fall of the ball and the athlete's height give sizes that differ by {pct:1} %, so the distance is less sure. Next time: the right height for this athlete, and the phone still on its stand",
  "गेंद का गिरना और एथलीट की ऊँचाई {pct:1} % अलग आकार बताते हैं, इसलिए दूरी कम पक्की है। अगली बार: इसी एथलीट की सही ऊँचाई, और फ़ोन स्टैंड पर स्थिर",
); // NEW-HI

def(
  "BALL_GRAVITY_NEAR",
  "reason",
  "The fall of the ball and the athlete's height give the same size within {pct:1} %",
  "गेंद का गिरना और एथलीट की ऊँचाई {pct:1} % के भीतर एक ही आकार बताते हैं",
); // NEW-HI

def(
  "BALL_PATH_UNSURE",
  "reason",
  "The ball was not followed cleanly through the air, so the landing is sure to about {cm} cm only. Next time: a ball in another colour than the background, and more light",
  "हवा में गेंद साफ़ नहीं दिखी, इसलिए गिरने की जगह लगभग {cm} सेमी तक ही पक्की है। अगली बार: पृष्ठभूमि से अलग रंग की गेंद, और ज़्यादा रोशनी",
); // NEW-HI

def(
  "BALL_TOUCH_FROM_FLOOR",
  "reason",
  "The touch on the ground was not seen, so it was worked out from the path of the ball. Next time: nothing in front of the landing, and a ball in another colour than the ground",
  "गेंद का ज़मीन छूना नहीं दिखा, इसलिए उसे गेंद के रास्ते से निकाला गया। अगली बार: गिरने की जगह के आगे कुछ न हो, और गेंद ज़मीन से अलग रंग की हो",
); // NEW-HI

def(
  "BALL_GROUND_UNEVEN",
  "reason",
  "The ground at the landing seems {cm} cm higher or lower than at the heels, or the phone leans. Next time: level ground and a level phone",
  "गिरने की जगह की ज़मीन एड़ियों की जगह से {cm} सेमी ऊँची या नीची लगती है, या फ़ोन झुका है। अगली बार: समतल ज़मीन और सीधा फ़ोन",
); // NEW-HI

def(
  "BALL_HEELS_UNSURE",
  "reason",
  "The heels were not seen clearly before the throw, so line 1 is less sure. Next time: shoes in another colour than the ground, and nothing in front of the feet",
  "थ्रो से पहले एड़ियाँ साफ़ नहीं दिखीं, इसलिए रेखा 1 कम पक्की है। अगली बार: ज़मीन से अलग रंग के जूते, और पैरों के आगे कुछ न हो",
); // NEW-HI

def(
  "BALL_FACED_THROW",
  "reason",
  "The athlete seems to have faced the throw. Next time: stand with the back to it",
  "एथलीट का मुँह थ्रो की ओर लगता है। अगली बार: थ्रो की ओर पीठ करके खड़े हों",
); // NEW-HI

def(
  "BALL_RELEASE_NOT_SEEN",
  "reason",
  "The app could not see where the ball left the hands, so only the distance from the heels is given. Next time: the whole body and the raised arms in the picture",
  "ऐप नहीं देख सका कि गेंद हाथों से कहाँ छूटी, इसलिए केवल एड़ियों से दूरी दी गई है। अगली बार: पूरा शरीर और उठी बाँहें तस्वीर में",
); // NEW-HI

def(
  "BALL_ONE_HAND",
  "reason",
  "The hands were {cm} cm apart when the ball was let go. Next time: throw with both hands on the ball",
  "गेंद छोड़ते समय हाथ {cm} सेमी दूर थे। अगली बार: दोनों हाथों से गेंद फेंकें",
); // NEW-HI

def(
  "BALL_LOW_RELEASE",
  "reason",
  "The ball was let go below the head. Next time: let go above the head",
  "गेंद सिर से नीचे छोड़ी गई। अगली बार: सिर के ऊपर छोड़ें",
); // NEW-HI

def(
  "BALL_STEPPED",
  "reason",
  "The heels moved {cm} cm towards the throw before the ball was let go. Next time: keep the feet in place until the ball is gone",
  "गेंद छूटने से पहले एड़ियाँ {cm} सेमी थ्रो की ओर खिसकीं। अगली बार: गेंद छूटने तक पैर अपनी जगह रखें",
); // NEW-HI

def(
  "METHOD_BALL_FLIGHT",
  "method",
  "Ball throw · {m:2} m from the heels to the first touch · {releaseM:2} m from the point of release · Size from the height, {heightCm:1} cm",
  "गेंद थ्रो · एड़ियों से पहले संपर्क तक {m:2} मीटर · छोड़ने की जगह से {releaseM:2} मीटर · आकार ऊँचाई से, {heightCm:1} सेमी",
); // NEW-HI

def(
  "METHOD_BALL_HEELS",
  "method",
  "Ball throw · {m:2} m from the heels to the first touch · Size from the height, {heightCm:1} cm",
  "गेंद थ्रो · एड़ियों से पहले संपर्क तक {m:2} मीटर · आकार ऊँचाई से, {heightCm:1} सेमी",
); // NEW-HI

def(
  "BALL_CLIP_NOT_READ",
  "reject",
  "The recording could not be read, so nothing was measured. Record the throw again",
  "रिकॉर्डिंग पढ़ी नहीं जा सकी, इसलिए कुछ नापा नहीं गया। थ्रो फिर से रिकॉर्ड करें",
); // NEW-HI

def(
  "BALL_THROW_NOT_SEEN",
  "reject",
  "The app saw no still stand followed by a throw, so nothing was measured. Next time: whole body in the picture, side-on and still until the high beep, then throw",
  "ऐप ने स्थिर खड़े होना और उसके बाद थ्रो नहीं देखा, इसलिए कुछ नापा नहीं गया। अगली बार: पूरा शरीर तस्वीर में, ऊँची बीप तक बगल से और स्थिर, फिर फेंकें",
); // NEW-HI

def(
  "BALL_STAND_NOT_READ",
  "reject",
  "The athlete could not be read clearly in the still stand, so there is no size and no line 1. Next time: head to feet in the picture, nobody close by, more light",
  "स्थिर खड़े एथलीट साफ़ नहीं पढ़े जा सके, इसलिए न आकार मिला न रेखा 1। अगली बार: सिर से पैर तक तस्वीर में, पास में कोई नहीं, ज़्यादा रोशनी",
); // NEW-HI

def(
  "BALL_FLIGHT_NOT_READ",
  "reject",
  "The ball was not found in the air, so nothing was measured. Next time: a ball in another colour than the background, the whole flight in the picture, the phone still on its stand",
  "हवा में गेंद नहीं मिली, इसलिए कुछ नापा नहीं गया। अगली बार: पृष्ठभूमि से अलग रंग की गेंद, पूरी उड़ान तस्वीर में, फ़ोन स्टैंड पर स्थिर",
); // NEW-HI

def(
  "BALL_LEFT_PICTURE",
  "reject",
  "The ball left the picture before it landed. Next time: the phone further away, or the athlete nearer to the edge",
  "गेंद गिरने से पहले तस्वीर से बाहर चली गई। अगली बार: फ़ोन और दूर रखें, या एथलीट किनारे के और पास",
); // NEW-HI

def(
  "BALL_LANDING_NOT_READ",
  "reject",
  "The ball was seen in the air but not down to the ground. Next time: the landing in the picture, nothing in front of it",
  "गेंद हवा में दिखी पर ज़मीन तक नहीं। अगली बार: गिरने की जगह तस्वीर में हो, उसके आगे कुछ न हो",
); // NEW-HI

def(
  "METHOD_BJUMP_FLOOR",
  "method",
  "Broad jump · {jumpCm:1} cm on the floor, front of the toes to back of the rear heel · Size from the height, {heightCm:1} cm",
  "लंबी कूद · फ़र्श पर {jumpCm:1} सेमी, पंजों के आगे से पिछली एड़ी के पीछे तक · आकार ऊँचाई से, {heightCm:1} सेमी",
); // NEW-HI

def(
  "METHOD_BJUMP_LINE",
  "method",
  "AI Broad Jump (take-off line to rear heel) · {jumpCm:1} cm · Two-foot lift +{liftCm:1} cm · Knee {kneeDeg:0}°",
  "AI ब्रॉड जंप (टेक-ऑफ़ रेखा से पीछे की एड़ी) · {jumpCm:1} cm · दोनों पैरों का उठाव +{liftCm:1} cm · घुटना {kneeDeg:0}°",
); // NEW-HI

def(
  "AUDIT_BJUMP_LINE",
  "audit",
  "Valid two-foot jump: {jumpCm:1} cm (Take-off line to rear heel {lineToHeelCm:1} cm · Lead toe {toeOverLineCm:1} cm over the line, below 0 is behind it · Body travel {travelCm:1} cm · Lift +{liftCm:1} cm · Landing spread {spreadCm:1} cm)",
  "मान्य दो-पैर की कूद: {jumpCm:1} cm (टेक-ऑफ़ रेखा से पीछे की एड़ी {lineToHeelCm:1} cm · आगे का पंजा रेखा से {toeOverLineCm:1} cm आगे, 0 से कम यानी पीछे · शरीर की चाल {travelCm:1} cm · उठाव +{liftCm:1} cm · उतरते समय पैरों का फैलाव {spreadCm:1} cm)",
); // NEW-HI

def(
  "SITUP_AGE_NEEDED",
  "reject",
  "Age needed: the counting window depends on the athlete's age. Register the athlete's age; under the Concept Note profile the sit-up window is 30 s under 12 and 45 s from 12.",
  "आयु चाहिए: गिनती की अवधि एथलीट की आयु पर निर्भर है। एथलीट की आयु दर्ज करें; कॉन्सेप्ट नोट प्रोफ़ाइल में सिट-अप की अवधि 12 साल से कम के लिए 30 सेकंड और 12 से ऊपर के लिए 45 सेकंड है।",
); // NEW-HI

def(
  "SITUP_NO_FRAMES",
  "reject",
  "No usable frames after 'go': the athlete was not in view after the 'go' signal, or the recording stopped before it.",
  "'शुरू' के बाद कोई मान्य फ्रेम नहीं: 'शुरू' के संकेत के बाद एथलीट दिखा नहीं, या रिकॉर्डिंग उससे पहले रुक गई।",
); // NEW-HI

def(
  "SITUP_NEVER_FLAT",
  "reject",
  "Rule 2c: never lay flat on the back (lowest torso {minTorso:0}° > {maxFlat}°). The athlete must lie flat (torso {maxFlat}° or less, hip {minHip}° or more) between sit-ups.",
  "नियम 2c: पीठ के बल सीधा नहीं लेटे (न्यूनतम धड़ {minTorso:0}° > {maxFlat}°)। सिट-अप के बीच एथलीट सीधा लेटे (धड़ {maxFlat}° या कम, कूल्हा {minHip}° या अधिक)।",
  { foul: true },
); // NEW-HI

def(
  "SITUP_NO_CYCLE",
  "reject",
  "No sit-up curl cycle (torso {range:0}° range): complete a full flat ({maxFlat}° or less) → curl up to the knees ({minTop}° or more) → flat cycle.",
  "सिट-अप गति नहीं मिली (धड़ की गति {range:0}°): पूरा चक्र करें: सीधा लेटना ({maxFlat}° या कम) → घुटनों तक उठना ({minTop}° या अधिक) → फिर सीधा लेटना।",
); // NEW-HI

def(
  "SITUP_ALL_FOULED",
  "reject",
  "0/{reps} valid reps: every rep broke a rule (see the rep list).",
  "0/{reps} मान्य सिट-अप: हर सिट-अप में नियम टूटा (रेप सूची देखें)।",
  { foul: true },
); // NEW-HI

// ---- What broke a recording (src/integrity/continuity.js). The five breaks the phone itself reported cap a green
// result at amber (reasons); the two that rest on an own-design limit are phrases only and never change a result
// ----
def(
  "TAKE_APP_IN_BACKGROUND",
  "reason",
  "Recording interrupted: the app was in the background at {atSec:1} s for {forSec:1} s, so the result is capped at amber. Check it, or record again",
  "रिकॉर्डिंग बीच में रुकी: {atSec:1} सेकंड पर ऐप {forSec:1} सेकंड के लिए पीछे चला गया, इसलिए नतीजा एम्बर है। इसे जाँचें या फिर रिकॉर्ड करें",
); // NEW-HI

def(
  "TAKE_CAMERA_INTERRUPTED",
  "reason",
  "Recording interrupted: the camera was interrupted at {atSec:1} s for {forSec:1} s, so the result is capped at amber. Check it, or record again",
  "रिकॉर्डिंग बीच में रुकी: {atSec:1} सेकंड पर कैमरा {forSec:1} सेकंड के लिए रुका, इसलिए नतीजा एम्बर है। इसे जाँचें या फिर रिकॉर्ड करें",
); // NEW-HI

def(
  "TAKE_RECORDER_PAUSED",
  "reason",
  "Recording interrupted: the recorder paused at {atSec:1} s for {forSec:1} s, so the result is capped at amber. Check it, or record again",
  "रिकॉर्डिंग बीच में रुकी: {atSec:1} सेकंड पर रिकॉर्डर {forSec:1} सेकंड के लिए रुका, इसलिए नतीजा एम्बर है। इसे जाँचें या फिर रिकॉर्ड करें",
); // NEW-HI

def(
  "TAKE_CAMERA_LOST",
  "reason",
  "Recording interrupted: the camera stopped at {atSec:1} s, so the result is capped at amber. Check it, or record again",
  "रिकॉर्डिंग बीच में रुकी: {atSec:1} सेकंड पर कैमरा बंद हो गया, इसलिए नतीजा एम्बर है। इसे जाँचें या फिर रिकॉर्ड करें",
); // NEW-HI

def(
  "TAKE_RECORDER_FAILED",
  "reason",
  "Recording interrupted: the recorder failed at {atSec:1} s, so the result is capped at amber. Check it, or record again",
  "रिकॉर्डिंग बीच में रुकी: {atSec:1} सेकंड पर रिकॉर्डर विफल हो गया, इसलिए नतीजा एम्बर है। इसे जाँचें या फिर रिकॉर्ड करें",
); // NEW-HI

def(
  "TAKE_FRAMES_STOPPED",
  "part",
  "no frame was analysed for {forSec:1} s from {atSec:1} s",
  "{atSec:1} सेकंड से {forSec:1} सेकंड तक कोई फ़्रेम नहीं जाँचा गया",
); // NEW-HI

def(
  "TAKE_FILE_SHORTER",
  "part",
  "the saved video is {missingSec:1} s shorter than the {recordedSec:1} s recorded",
  "सहेजा गया वीडियो रिकॉर्ड किए गए {recordedSec:1} सेकंड से {missingSec:1} सेकंड छोटा है",
); // NEW-HI

def(
  "CAMERA_SOURCE_SUSPECT",
  "reason",
  "The camera looks like a virtual or fake camera ({label}), so the result is capped at amber: record with the phone's own camera",
  "कैमरा वर्चुअल या नकली कैमरा लगता है ({label}), इसलिए नतीजा एम्बर है: फ़ोन के अपने कैमरे से रिकॉर्ड करें",
); // NEW-HI

// ---- Sit-ups: a rule check that could not be done is amber with one of these (STEP2 job situps; Hindi not yet
// read by a native speaker) ----
def(
  "SITUP_2A_UNVERIFIED",
  "reason",
  "Rule 2a (hands clasped behind the neck) could not be checked on {reps} counted sit-ups: the wrist and ear were seen in under {minShare:pct}% of their frames, so the result is amber",
  "नियम 2a (हाथ गर्दन के पीछे) {reps} गिने गए सिट-अप पर जाँचा नहीं जा सका: उनके {minShare:pct}% से कम फ़्रेम में कलाई और कान दिखे, इसलिए नतीजा पीला है",
); // NEW-HI

def(
  "SITUP_2B_UNVERIFIED",
  "reason",
  "Rule 2b (elbows forward, no push-off) could not be checked on {reps} counted sit-ups: the elbow or the floor line was not seen well enough, so the result is amber",
  "नियम 2b (कोहनी आगे, ज़मीन से धक्का नहीं) {reps} गिने गए सिट-अप पर जाँचा नहीं जा सका: कोहनी या ज़मीन की रेखा ठीक से नहीं दिखी, इसलिए नतीजा पीला है",
); // NEW-HI

def(
  "SITUP_2C_UNVERIFIED",
  "reason",
  "Rule 2c (elbows back flat on the floor) could not be checked on {reps} counted sit-ups: the elbow or the floor line was not seen at the end of the sit-up, so the result is amber",
  "नियम 2c (कोहनी ज़मीन पर सीधी वापस) {reps} गिने गए सिट-अप पर जाँचा नहीं जा सका: सिट-अप के अंत में कोहनी या ज़मीन की रेखा नहीं दिखी, इसलिए नतीजा पीला है",
); // NEW-HI

def(
  "SITUP_HEEL_GAP",
  "reason",
  "Heels {gapCm:1} cm from the buttocks at the start (over {limit} cm), flagged; the sit-ups still counted",
  "शुरुआत में एड़ियाँ नितंब से {gapCm:1} cm दूर ({limit} cm से अधिक), चिह्नित; सिट-अप फिर भी गिने गए",
); // NEW-HI

def(
  "SITUP_HEEL_GAP_UNVERIFIED",
  "reason",
  "The distance of the heels from the buttocks at the start could not be checked: {why:code}, so the result is amber",
  "शुरुआत में एड़ियों की नितंब से दूरी जाँची नहीं जा सकी: {why:code}, इसलिए नतीजा पीला है",
); // NEW-HI

def(
  "SITUP_FRAMES_MISSING",
  "reason",
  "Only {share:pct}% of the frames after 'go' had a usable pose (at least {minShare:pct}% are needed), so some sit-ups or fouls may have been missed; the result is amber",
  "'शुरू' के बाद केवल {share:pct}% फ़्रेम में उपयोगी पोज़ था (कम से कम {minShare:pct}% चाहिए), इसलिए कुछ सिट-अप या फाउल छूट सकते हैं; नतीजा पीला है",
); // NEW-HI

def("SITUP_WHY_HEEL_HIDDEN", "part", "the heel was not seen", "एड़ी नहीं दिखी"); // NEW-HI

def(
  "SITUP_WHY_NO_SCALE",
  "part",
  "there is no measured height for this athlete from this session (measure Height with the camera first; a typed height does not count)",
  "इस सत्र में इस एथलीट की कैमरे से मापी गई ऊँचाई नहीं है (पहले कैमरे से ऊँचाई मापें; हाथ से दर्ज ऊँचाई नहीं गिनी जाती)",
); // NEW-HI

def(
  "SITUP_WHY_NO_BUTTOCK",
  "part",
  "the back of the body (the buttocks) could not be found in the body outline",
  "शरीर की रूपरेखा में शरीर का पिछला भाग (नितंब) नहीं मिला",
); // NEW-HI

def(
  "INCOMPLETE_REP",
  "part",
  "incomplete sit-up: the elbows did not reach the knees (not counted; not a rule foul)",
  "अधूरा सिट-अप: कोहनी घुटनों तक नहीं पहुँची (गिना नहीं गया; नियम का फाउल नहीं)",
); // NEW-HI

def(
  "REP_INCOMPLETE",
  "audit",
  "Rep #{n}: not counted, incomplete (the elbows did not reach the knees)",
  "रेप #{n}: गिना नहीं गया, अधूरा (कोहनी घुटनों तक नहीं पहुँची)",
); // NEW-HI

def(
  "SITUP_INCOMPLETE_UNVERIFIED",
  "reason",
  "Whether the elbows reached the knees could not be checked on {reps} counted sit-ups: the elbow was not seen well enough, so the result is amber",
  "{reps} गिने गए सिट-अप पर यह नहीं जाँचा जा सका कि कोहनी घुटनों तक पहुँची या नहीं: कोहनी ठीक से नहीं दिखी, इसलिए नतीजा पीला है",
); // NEW-HI

def(
  "SITUP_ALL_INCOMPLETE",
  "reject",
  "0/{reps} counted: no sit-up was complete (the elbows did not reach the knees; see the rep list)",
  "0/{reps} गिने गए: कोई सिट-अप पूरा नहीं हुआ (कोहनी घुटनों तक नहीं पहुँची; रेप सूची देखें)",
  { foul: true },
); // NEW-HI (the athlete's own failure: it uses the attempt, like SITUP_ALL_FOULED)

def("FOUL_2B_FORWARD", "part", "elbows did not come forward past the shoulder", "कोहनी कंधे से आगे नहीं आई"); // NEW-HI

def(
  "REP_VALID_UNVERIFIED",
  "audit",
  "Rep #{n}: counted · flat {flatDeg:0}° → curl {curlDeg:0}° (knee {kneeDeg:0}°) · could not be checked: {rules:code: ; }",
  "रेप #{n}: गिना गया · सीधा {flatDeg:0}° → कर्ल {curlDeg:0}° (घुटना {kneeDeg:0}°) · जाँचा नहीं जा सका: {rules:code: ; }",
); // NEW-HI

def("SITUP_CHECK_2A", "part", "rule 2a (hands behind the neck)", "नियम 2a (हाथ गर्दन के पीछे)"); // NEW-HI

// NEW-HI
def("SITUP_CHECK_2B", "part", "rule 2b (elbows forward, no push-off)", "नियम 2b (कोहनी आगे, ज़मीन से धक्का नहीं)");

def("SITUP_CHECK_2C", "part", "rule 2c (elbows back flat)", "नियम 2c (कोहनी ज़मीन पर सीधी वापस)"); // NEW-HI

// NEW-HI
def("SITUP_CHECK_INCOMPLETE", "part", "whether the elbows reached the knees", "कोहनी घुटनों तक पहुँची या नहीं");

// Sit-ups read again from the recording (28 Dec 2026): src/tests/sit-ups/result.js. {list}: the numbers of
// the sit-ups, as under their pictures.
def(
  "SITUP_HANDS_UNSURE",
  "reason",
  "Sit-up {list}: not sure whether the hands stayed behind the neck; counted, look at the picture. Next time: keep the fingers clasped",
  "सिट-अप {list}: पक्का नहीं कि हाथ गर्दन के पीछे रहे; गिना गया, तस्वीर देखें। अगली बार: उँगलियाँ फँसाए रखें",
); // NEW-HI

def(
  "SITUP_PUSH_UNSURE",
  "reason",
  "Sit-up {list}: not sure whether an elbow pushed off the floor; counted, look at the picture. Next time: lift the elbows together with the back",
  "सिट-अप {list}: पक्का नहीं कि कोहनी से ज़मीन को धक्का दिया या नहीं; गिना गया, तस्वीर देखें। अगली बार: कोहनियाँ पीठ के साथ उठाएँ",
); // NEW-HI

def(
  "SITUP_REACH_UNSURE",
  "reason",
  "Sit-up {list}: not sure whether the elbows touched the knees; counted, look at the picture. Next time: come up until they touch",
  "सिट-अप {list}: पक्का नहीं कि कोहनियाँ घुटनों से छुईं; गिना गया, तस्वीर देखें। अगली बार: छूने तक ऊपर आएँ",
); // NEW-HI

def(
  "SITUP_BACK_UNSURE",
  "reason",
  "Sit-up {list}: not sure whether the back came down flat; counted, look at the picture. Next time: lay the shoulders right down",
  "सिट-अप {list}: पक्का नहीं कि पीठ पूरी सीधी लौटी; गिना गया, तस्वीर देखें। अगली बार: कंधे पूरे ज़मीन पर रखें",
); // NEW-HI

def(
  "SITUP_ELBOWS_UNSURE",
  "reason",
  "Sit-up {list}: not sure whether the elbows came back to the floor; counted, look at the picture. Next time: touch the floor with the elbows",
  "सिट-अप {list}: पक्का नहीं कि कोहनियाँ ज़मीन पर लौटीं; गिना गया, तस्वीर देखें। अगली बार: कोहनियों से ज़मीन छुएँ",
); // NEW-HI

def(
  "SITUP_COUNT_DIFFERS",
  "reason",
  "The movement in the picture shows {picture} sit-ups, the body {body}: check the pictures. Next time: nobody else moves near the athlete",
  "तस्वीर की हरकत {picture} सिट-अप बताती है, शरीर {body}: तस्वीरें जाँचें। अगली बार: एथलीट के पास कोई और न हिले",
); // NEW-HI

def(
  "SITUP_COUNT_NOT_READ",
  "reason",
  "The sit-ups could not be counted a second time from the movement in the picture. Next time: more light, and the phone still on its stand",
  "तस्वीर की हरकत से दूसरी गिनती नहीं हो सकी। अगली बार: ज़्यादा रोशनी, और फ़ोन स्टैंड पर स्थिर",
); // NEW-HI

def(
  "SITUP_CLIP_NOT_READ",
  "reason",
  "The recording could not be read again picture by picture: this is the live count. Next time: hold the phone still on its stand and record again",
  "रिकॉर्डिंग तस्वीर-दर-तस्वीर दोबारा नहीं पढ़ी जा सकी: यह सीधी गिनती है। अगली बार: फ़ोन स्टैंड पर स्थिर रखें और फिर रिकॉर्ड करें",
); // NEW-HI

def(
  "SITUP_NOT_READY",
  "reject",
  "There was no 'go': the athlete was not seen lying flat, knees bent, hands behind the neck. Next time: lie ready side-on to the phone and wait for 'go'",
  "'शुरू' नहीं हुआ: एथलीट सीधा लेटा, घुटने मुड़े, हाथ गर्दन के पीछे नहीं दिखा। अगली बार: फ़ोन की ओर बगल से तैयार लेटें और 'शुरू' का इंतज़ार करें",
); // NEW-HI

def(
  "SITUP_NONE_SEEN",
  "reject",
  "No sit-up was seen after 'go'. Next time: whole body in the picture, from flat on the back up to the knees and back",
  "'शुरू' के बाद कोई सिट-अप नहीं दिखा। अगली बार: पूरा शरीर तस्वीर में, सीधे लेटने से घुटनों तक और वापस",
); // NEW-HI

def("FOUL_2C_BACK", "part", "the back did not come down flat", "पीठ सीधी वापस नहीं आई"); // NEW-HI

def(
  "REP_UNSURE",
  "audit",
  "Rep #{n}: counted, not sure: {fouls:code: · }",
  "रेप #{n}: गिना गया, पक्का नहीं: {fouls:code: · }",
); // NEW-HI

def(
  "METHOD_SITUPS_CLIP",
  "method",
  "Read again from the recording, {windowSec} s: {counted} of {reps} sit-ups counted. Clear fouls are not counted",
  "रिकॉर्डिंग से दोबारा पढ़ा गया, {windowSec} सेकंड: {reps} में से {counted} सिट-अप गिने गए। साफ़ फाउल नहीं गिने जाते",
); // NEW-HI

/** The catalogue, read-only. @type {Readonly<Record<string, Readonly<Entry>>>} */
export const CATALOGUE = Object.freeze(C);

/**
 * Short English names for the codes that are better named by hand (used by exports and the sync, never shown to
 * the athlete).
 */
const LABELS = Object.freeze({
  REP_VALID: "Rep #{n}",
  REP_VALID_KNEE_OVER: "Rep #{n}",
  REP_UNSURE: "Rep #{n}",
  REP_FOUL: "Rep #{n}",
  REP_VALID_UNVERIFIED: "Rep #{n}",
  REP_INCOMPLETE: "Rep #{n}",
  REP_IN_PROGRESS: "Rep #{n}",
  AUDIT_JUMP: "Jump #{n}",
  AUDIT_TIMING_SPRINT: "Timing",
  AUDIT_TIMING_SHUTTLE: "Timing",
  AUDIT_TIMING_RUN: "Timing",
  FINISH_FROM_POSE: "Finish",
  FINISH_FROM_MOTION_CENTRE: "Finish",
  AUDIT_LANDING: "Landing",
  AUDIT_HEIGHT: "Standing Height",
  AUDIT_SITREACH: "Peak Held Reach",
  AUDIT_SITREACH_PICTURE: "Peak Held Reach",
  AUDIT_BJUMP: "Standing Broad Jump",
  AUDIT_BJUMP_LINE: "Standing Broad Jump",
  AUDIT_MANUAL: "Manual",
  AUDIT_RETAKE: "Retake",
  AUDIT_REPLACES: "Replaces",
  AUDIT_SUPERSEDED: "Superseded",
  SHORT_CLIP: "Short clip",
  FRAME_RATE_LOW: "Phone limits",
  POSE_ON_CPU: "Phone limits",
  VIDEO_BELOW_REQUIRED: "Video quality",
  TAKE_APP_IN_BACKGROUND: "Recording interrupted",
  TAKE_CAMERA_INTERRUPTED: "Recording interrupted",
  TAKE_RECORDER_PAUSED: "Recording interrupted",
  TAKE_CAMERA_LOST: "Recording interrupted",
  TAKE_RECORDER_FAILED: "Recording interrupted",
  CAMERA_SOURCE_SUSPECT: "Camera source",
});

/** The names inside a template. @param {string} text @returns {string[]} */
export function placeholders(text) {
  return [...text.matchAll(/\{(\w+)(?::[^:}]*(?::[^}]*)?)?\}/g)].map(m => m[1]);
}

/**
 * @param {unknown} v
 * @param {string|undefined} fmt
 * @param {string|undefined} sep
 * @param {Lang} lang
 * @returns {string}
 */
function show(v, fmt, sep, lang) {
  if (Array.isArray(v)) return v.map(x => show(x, fmt, undefined, lang)).join(sep ?? ", ");
  if (v === null || v === undefined || (typeof v === "number" && !Number.isFinite(v))) return "–";
  if (fmt === "code") return renderCode(String(v), undefined, lang);
  if (fmt === "mmss") return formatMinSec(Number(v)) || "–";
  if (fmt === "pct") return (100 * Number(v)).toFixed(0);
  if (fmt && /^\d+$/.test(fmt)) return Number(v).toFixed(Number(fmt));
  return String(v);
}

/**
 * The words for a code and its numbers. An unknown code (a result from a newer app) shows as the code itself,
 * never as a guess.
 * @param {string} code
 * @param {Record<string, unknown>|undefined} params
 * @param {Lang} lang
 * @returns {string}
 */
function renderCode(code, params, lang) {
  const e = C[code];
  if (!e) return code;
  const p = params || {};
  return (lang === "hi" ? e.hi : e.en).replace(/\{(\w+)(?::([^:}]*)(?::([^}]*))?)?\}/g, (_m, name, fmt, sep) =>
    show(p[name], fmt, sep, lang),
  );
}

/** @param {Reason|null|undefined} r @param {Lang} lang @returns {string} */
export function renderReason(r, lang) {
  return r ? renderCode(r.code, r.params, lang === "hi" ? "hi" : "en") : "";
}

/** @param {{code: string, params?: Record<string, unknown>}|null|undefined} a @param {Lang} lang @returns {string} */
export function renderAudit(a, lang) {
  return a ? renderCode(a.code, a.params, lang === "hi" ? "hi" : "en") : "";
}

/** @param {Reason|null|undefined} m @param {Lang} lang @returns {string} */
export function renderMethod(m, lang) {
  return m ? renderCode(m.code, m.params, lang === "hi" ? "hi" : "en") : "";
}

/**
 * Several reasons in one line.
 * @param {Array<Reason>|null|undefined} list
 * @param {Lang} lang
 * @param {string} [sep]
 * @returns {string}
 */
export function renderReasons(list, lang, sep = "; ") {
  return (list || []).map(r => renderReason(r, lang)).join(sep);
}

/**
 * A short English name for a code, for the CSV and the sync (never shown on a screen). `params.n` fills a
 * "#{n}" in the name.
 * @param {string} code
 * @param {Record<string, unknown>} [params]
 * @returns {string}
 */
export function englishLabel(code, params) {
  const hand = /** @type {Record<string, string|undefined>} */ (LABELS)[code];
  const base =
    hand ??
    code
      .toLowerCase()
      .replace(/_/g, " ")
      .replace(/^./, c => c.toUpperCase());
  return base.replace(/\{n\}/g, () => String(params && params.n !== undefined ? params.n : "?"));
}

/**
 * @param {string} code
 * @returns {boolean} true when the code is a rejection for breaking a rule (it counts as an attempt)
 */
export const isFoulCode = code => !!(C[code] && C[code].foul);

/** @param {string} code @returns {"foul"|"nothing"} the kind of a rejection with this code */
export const rejectKindOf = code => (isFoulCode(code) ? "foul" : "nothing");

/**
 * A reason, method or audit item in the stored shape. `params` is left out when there are none.
 * @param {string} code
 * @param {Record<string, unknown>} [params]
 * @returns {Reason}
 */
export function reason(code, params) {
  return params && Object.keys(params).length ? { code, params } : { code };
}

/**
 * The catalogue code of a sit-up foul label ("2b-pushoff" gives "FOUL_2B_PUSHOFF").
 * @param {string} label
 * @returns {string}
 */
export const foulCode = label => "FOUL_" + label.toUpperCase().replace(/-/g, "_");

/**
 * The code for why the torso was not read at the finish (see FINISH_REASONS).
 * @param {string|null|undefined} why
 * @returns {string}
 */
export const finishWhyCode = why =>
  why && C["FINISH_WHY_" + why.toUpperCase()] ? "FINISH_WHY_" + why.toUpperCase() : "FINISH_WHY_UNKNOWN";

/**
 * Add reasons to a result without changing it. A reason with a code already listed is not added twice.
 * @template {{reasons?: Reason[]}} R
 * @param {R} result
 * @param {...Reason} add
 * @returns {R}
 */
export function withReasons(result, ...add) {
  const have = result.reasons || [];
  const fresh = add.filter(a => !have.some(h => h.code === a.code));
  return { ...result, reasons: have.concat(fresh) };
}
