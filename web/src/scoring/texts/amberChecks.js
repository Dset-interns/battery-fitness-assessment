// Texts: why a result is amber, from the clip, the phone and the confidence meter.

/** @satisfies {Record<string, import("../reasons.js").Entry>} */
export const AMBER_CHECKS = {
  // ---- Why a result is amber: caps from the clip, the phone and the video ----
  SHORT_CLIP: {
    kind: "reason",
    en: "Short clip: {seconds:2} s recorded, under the {minSec:0} s minimum, so the result is capped at amber",
    hi: "छोटी क्लिप: {seconds:2} सेकंड रिकॉर्ड हुए, न्यूनतम {minSec:0} सेकंड से कम, इसलिए नतीजा पीले पर सीमित है",
  }, // NEW-HI

  FRAME_RATE_LOW: {
    kind: "reason",
    en: "Reduced accuracy: the frame rate of {fps:0} fps is under the {need} fps this test needs for a green result, so the result is capped at amber",
    hi: "कम सटीकता: फ़्रेम रेट {fps:0} fps है, हरे नतीजे के लिए इस टेस्ट को {need} fps चाहिए, इसलिए नतीजा पीले पर सीमित है",
  }, // NEW-HI

  POSE_ON_CPU: {
    kind: "reason",
    en: "Reduced accuracy: this phone ran the pose model on the CPU, which is too slow to follow a jump closely, so the result is capped at amber",
    hi: "कम सटीकता: इस फ़ोन ने पोज़ मॉडल CPU पर चलाया, जो कूद को बारीकी से पकड़ने के लिए बहुत धीमा है, इसलिए नतीजा पीले पर सीमित है",
  }, // NEW-HI

  VIDEO_BELOW_REQUIRED: {
    kind: "reason",
    en: "Video quality: the camera gave {w}x{h} at {fps:1} fps, below {reqW}x{reqH} at {reqFps} fps, so the result is capped at amber",
    hi: "वीडियो की गुणवत्ता: कैमरे ने {w}x{h}, {fps:1} fps दिया, जो {reqW}x{reqH}, {reqFps} fps से कम है, इसलिए नतीजा पीले पर सीमित है",
  }, // NEW-HI

  // ---- The confidence meter (src/scoring/confidenceMeter.js) and the checks added after the virtual tests of 27
  // Dec 2026 ----
  CONFIDENCE_SCORE: {
    kind: "reason",
    en: "The checks add up to {score:0} of 100 points; green needs {minScore:0}",
    hi: "जाँचों के {score:0} / 100 अंक बने; हरे के लिए {minScore:0} चाहिए",
  }, // NEW-HI

  CHECK_NOT_DONE: {
    kind: "reason",
    en: "This could not be checked, so the result cannot be green: {what:code}",
    hi: "इसकी जाँच नहीं हो सकी, इसलिए नतीजा हरा नहीं हो सकता: {what:code}",
  }, // NEW-HI

  VJ_MOVED_UNSURE: {
    kind: "reason",
    en: "The athlete did not land where they stood for line 1 ({cm:1} cm off). Coming closer to the phone makes the jump look higher. Next time: jump straight up and land on the same spot; a mark on the floor helps",
    hi: "एथलीट वहाँ नहीं उतरा जहाँ रेखा 1 के समय खड़ा था ({cm:1} सेमी का अंतर)। फ़ोन के पास आने से कूद ऊँची दिखती है। अगली बार: सीधे ऊपर कूदें और उसी जगह उतरें; ज़मीन पर निशान मदद करता है",
  }, // NEW-HI

  VJ_SCALE_BODY_DISAGREE: {
    kind: "reason",
    en: "The A4 sheet and your measured height differ by {pct:0} percent. Stand so that the raised hand almost touches the wall with the sheet",
    hi: "A4 शीट और आपकी मापी गई ऊँचाई में {pct:0} प्रतिशत का अंतर है। ऐसे खड़े हों कि उठा हुआ हाथ शीट वाली दीवार को लगभग छुए",
  }, // NEW-HI

  VJ_SIZE_UNSURE: {
    kind: "reason",
    en: "The athlete's size could not be read surely, and the centimetres come from it. Next time: stand straight and still for a second before raising the arm, arms down, head and feet in the picture, on the spot of the jump",
    hi: "एथलीट का आकार पक्का नहीं पढ़ा जा सका, और सेंटीमीटर उसी से मिलते हैं। अगली बार: हाथ उठाने से पहले कूदने की जगह पर एक सेकंड सीधे और स्थिर खड़े रहें, हाथ नीचे, सिर और पैर तस्वीर में",
  }, // NEW-HI

  VJ_ARM_LENGTH: {
    kind: "reason",
    en: "The raised arm was {cm:0} cm longer or shorter in the jump than at line 1, so it was not fully stretched both times. Next time: stretch the arm fully for line 1 and again at the top of the jump",
    hi: "कूद में उठा हाथ रेखा 1 से {cm:0} सेमी लंबा या छोटा दिखा, यानी दोनों बार पूरा नहीं तना था। अगली बार: रेखा 1 पर और कूद के शिखर पर हाथ पूरा तानें",
  }, // NEW-HI

  VJ_NEAR_FEET_MORE: {
    kind: "reason",
    en: "The feet rose {feetCm:0} cm but the hand only {handCm:0} cm. The knees were probably pulled up, or the hand was not at its highest. Next time: keep the legs straight in the air and reach as high as possible at the top",
    hi: "पैर {feetCm:0} सेमी उठे पर हाथ केवल {handCm:0} सेमी। शायद घुटने ऊपर खींचे गए या हाथ सबसे ऊपर नहीं था। अगली बार: हवा में पैर सीधे रखें और शिखर पर हाथ जितना ऊँचा हो सके पहुँचाएँ",
  }, // NEW-HI

  VJ_NEAR_HAND_MORE: {
    kind: "reason",
    en: "The hand rose {handCm:0} cm but the feet only {feetCm:0} cm. The arm was probably not fully stretched at line 1. Next time: stretch the arm and shoulder fully before the 3, 2, 1",
    hi: "हाथ {handCm:0} सेमी उठा पर पैर केवल {feetCm:0} सेमी। शायद रेखा 1 पर हाथ पूरा तना नहीं था। अगली बार: 3, 2, 1 से पहले हाथ और कंधा पूरा तानें",
  }, // NEW-HI

  VJ_AIR_MORE: {
    kind: "reason",
    en: "The hand lines give {handCm:0} cm, but the time in the air fits a jump of {airCm:0} cm. The hand was probably not at its highest at the top. Next time: stretch the arm fully upwards at the top of the jump",
    hi: "हाथ की रेखाएँ {handCm:0} सेमी देती हैं, पर हवा में रहने का समय {airCm:0} सेमी की कूद बताता है। शायद शिखर पर हाथ सबसे ऊपर नहीं था। अगली बार: कूद के शिखर पर हाथ पूरा ऊपर तानें",
  }, // NEW-HI

  VJ_AIR_LESS: {
    kind: "reason",
    en: "The hand lines give {handCm:0} cm, but the time in the air fits a jump of only {airCm:0} cm. The arm was probably not fully stretched at line 1. Next time: stretch the arm and shoulder fully before the 3, 2, 1",
    hi: "हाथ की रेखाएँ {handCm:0} सेमी देती हैं, पर हवा में रहने का समय केवल {airCm:0} सेमी की कूद बताता है। शायद रेखा 1 पर हाथ पूरा तना नहीं था। अगली बार: 3, 2, 1 से पहले हाथ और कंधा पूरा तानें",
  }, // NEW-HI

  VJ_AIR_DISAGREE: {
    kind: "reason",
    en: "The hand lines give {handCm:0} cm, but the time in the air fits a jump of {airCm:0} cm. That is too far apart to trust fully. Check both lines on the picture. Next time: stretch the arm fully at line 1 and again at the top",
    hi: "हाथ की रेखाएँ {handCm:0} सेमी देती हैं, पर हवा में रहने का समय {airCm:0} सेमी की कूद बताता है। यह अंतर पूरे भरोसे के लिए बहुत है। तस्वीर पर दोनों रेखाएँ जाँचें। अगली बार: रेखा 1 पर और शिखर पर हाथ पूरा तानें",
  }, // NEW-HI

  VJ_AIR_NOT_READ: {
    kind: "reason",
    en: "The time in the air could not be read, so the jump was not checked a second way. Next time: keep both feet in the picture until after landing, in good light",
    hi: "हवा में रहने का समय नहीं पढ़ा जा सका, इसलिए कूद की दूसरी जाँच नहीं हुई। अगली बार: उतरने के बाद तक दोनों पैर तस्वीर में रखें, अच्छी रोशनी में",
  }, // NEW-HI

  VJ_NEAR_ARM: {
    kind: "reason",
    en: "The raised arm was {cm:1} cm longer or shorter in the jump than at line 1; {maxCm:0} cm is the limit. Next time: stretch the arm fully both times",
    hi: "कूद में उठा हाथ रेखा 1 से {cm:1} सेमी लंबा या छोटा दिखा; सीमा {maxCm:0} सेमी है। अगली बार: दोनों बार हाथ पूरा तानें",
  }, // NEW-HI

  VJ_NEAR_SPOT: {
    kind: "reason",
    en: "The athlete moved off the spot between line 1 and landing: {cm:1} cm, and {maxCm:0} cm is the limit. Next time: jump straight up and land where you stood; a mark on the floor helps",
    hi: "रेखा 1 और उतरने के बीच एथलीट जगह से हटा: {cm:1} सेमी, और सीमा {maxCm:0} सेमी है। अगली बार: सीधे ऊपर कूदें और वहीं उतरें जहाँ खड़े थे; ज़मीन पर निशान मदद करता है",
  }, // NEW-HI

  VJ_SHAKE_UNKNOWN: {
    kind: "reason",
    en: "The background is plain, so the app could not see whether the phone moved during the jump. Next time: choose a place with some objects or marks behind the athlete",
    hi: "पीछे का हिस्सा सादा है, इसलिए ऐप नहीं देख सका कि कूद के समय फ़ोन हिला या नहीं। अगली बार: ऐसी जगह चुनें जहाँ एथलीट के पीछे कुछ चीज़ें या निशान हों",
  }, // NEW-HI

  VJ_CLIP_NOT_READ: {
    kind: "reason",
    en: "The recording could not be read again, so this is only the quick reading made while recording",
    hi: "रिकॉर्डिंग दोबारा पढ़ी नहीं जा सकी, इसलिए यह केवल रिकॉर्डिंग के समय की त्वरित रीडिंग है",
  }, // NEW-HI

  PHONE_TILT_UNKNOWN: {
    kind: "reason",
    en: "The phone gave no tilt, so a tilted phone could not be corrected",
    hi: "फ़ोन ने झुकाव नहीं बताया, इसलिए झुके फ़ोन का सुधार नहीं हो सका",
  }, // NEW-HI

  PHONE_LEANS: {
    kind: "reason",
    en: "The phone was tilted {deg:1}°, more than {maxDeg:0}°. Set it upright",
    hi: "फ़ोन {deg:1}° झुका था, {maxDeg:0}° से अधिक। उसे सीधा रखें",
  }, // NEW-HI

  RUN_IDENTITY_UNVERIFIED: {
    kind: "reason",
    en: "The camera counts everybody who crosses the line and cannot tell who it was. Check the lap times",
    hi: "कैमरा लाइन पार करने वाले हर व्यक्ति को गिनता है और नहीं बता सकता कि वह कौन था। चक्करों के समय जाँचें",
  }, // NEW-HI

  BALL_BESIDE_TAPE: {
    kind: "reason",
    en: "The ball did not land on the tape line, so the distance is less sure. Check it with the tape",
    hi: "गेंद टेप की रेखा पर नहीं गिरी, इसलिए दूरी कम पक्की है। टेप से जाँचें",
  }, // NEW-HI

  BJ_FEET_APART_UNSURE: {
    kind: "reason",
    en: "The feet were {cm:0} cm apart for a moment in the air. Check that the take-off was with both feet",
    hi: "हवा में एक पल पैर {cm:0} सेमी अलग थे। जाँचें कि कूद दोनों पैरों से शुरू हुई",
  }, // NEW-HI

  SITREACH_TIP_ESTIMATED: {
    kind: "reason",
    en: "The fingertip could not be told apart from the leg or the foot, so it is estimated from the hand. Read the tape yourself",
    hi: "उँगली का सिरा पैर से अलग नहीं दिखा, इसलिए हाथ से अनुमान लगाया गया। टेप खुद पढ़ें",
  }, // NEW-HI

  SITUP_OUT_OF_VIEW: {
    kind: "reason",
    en: "The athlete was not seen for {sec:0} seconds, so sit-ups may be missing",
    hi: "एथलीट {sec:0} सेकंड तक नहीं दिखा, इसलिए कुछ सिट-अप छूटे हो सकते हैं",
  }, // NEW-HI

  CHECK_SCALE: { kind: "part", en: "the ruler (sheet, tape or lines)", hi: "पैमाना (शीट, टेप या रेखाएँ)" }, // NEW-HI

  CHECK_SEEN: { kind: "part", en: "the athlete clearly seen", hi: "एथलीट साफ़ दिखना" }, // NEW-HI

  CHECK_PHONE: { kind: "part", en: "the phone steady and level", hi: "फ़ोन स्थिर और समतल" }, // NEW-HI

  CHECK_RULES: { kind: "part", en: "the rules of the test", hi: "टेस्ट के नियम" }, // NEW-HI

  CHECK_SECOND: { kind: "part", en: "a second way of measuring", hi: "मापने का दूसरा तरीका" }, // NEW-HI

  CHECK_TAKE: { kind: "part", en: "one unbroken recording", hi: "बिना रुकावट की एक रिकॉर्डिंग" }, // NEW-HI

  CONFIDENCE_LOW: {
    kind: "reject",
    en: "Not saved: too little could be checked ({score:0} of 100 points, {minScore:0} needed). Fix the points below and record again.",
    hi: "सहेजा नहीं गया: बहुत कम जाँच हो सकी ({score:0} / 100 अंक, {minScore:0} चाहिए)। नीचे की बातें ठीक करके फिर रिकॉर्ड करें।",
  }, // NEW-HI

  VJ_NOT_A_JUMP: {
    kind: "reject",
    en: "Not a jump: the feet stayed up longer than anybody can jump. Jump from the floor, not from or onto a step or box, and do not touch the phone.",
    hi: "यह कूद नहीं थी: पैर इतनी देर ऊपर रहे जितना कोई कूद नहीं सकता। ज़मीन से कूदें, सीढ़ी या बॉक्स से नहीं, और फ़ोन को न छुएँ।",
  }, // NEW-HI

  VJ_ARM_BENT: {
    kind: "reject",
    en: "The arm was bent at the standing reach (elbow {deg:0}°, at least {minDeg:0}° needed). Stretch the arm fully, hold it, then jump.",
    hi: "स्टैंडिंग रीच पर हाथ मुड़ा था (कोहनी {deg:0}°, कम से कम {minDeg:0}° चाहिए)। हाथ पूरा तानें, रोकें, फिर कूदें।",
  }, // NEW-HI

  BJ_LEFT_PICTURE: {
    kind: "reject",
    en: "The landing was outside the picture. Put the phone further back, with the line near the side where the jump starts, and record again.",
    hi: "उतरने की जगह तस्वीर से बाहर थी। फ़ोन और पीछे रखें, रेखा उस किनारे के पास हो जहाँ से कूद शुरू होती है, और फिर रिकॉर्ड करें।",
  }, // NEW-HI
};
