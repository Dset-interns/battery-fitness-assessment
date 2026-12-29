// Texts: why an attempt gave no result, and the posture checks.

/** @satisfies {Record<string, import("../reasons.js").Entry>} */
export const REJECTIONS = {
  // ---- Rejections: the attempt gave no result ----
  // NEW-HI
  TOO_CLOSE: {
    kind: "reject",
    en: "Too close to the camera. Move the phone back a little.",
    hi: "कैमरे के बहुत पास। फ़ोन थोड़ा पीछे करें।",
  },

  // NEW-HI
  TOO_FAR: { kind: "reject", en: "Too far from the camera. Move the phone closer.", hi: "कैमरे से बहुत दूर। फ़ोन पास रखें।" },

  POSTURE_NOT_DETECTED: { kind: "reject", en: "Required posture not detected.", hi: "आवश्यक पोस्चर नहीं मिला।" },

  // ---- Posture gates: the attempt was stopped because the posture check never passed (the guidance the assessor
  // saw, kept as it was) ----
  GATE_A4_MARKER: {
    kind: "reject",
    en: "The A4 sheet was not set. Set the A4 sheet on the camera screen, then record again.",
    hi: "A4 शीट सेट नहीं थी। कैमरा स्क्रीन पर A4 शीट सेट करें, फिर दोबारा रिकॉर्ड करें।",
  }, // NEW-HI

  GATE_STEP_INTO_VIEW_MARK: {
    kind: "reject",
    en: "Stand next to your wall reference mark with your head and shoulders clearly visible.",
    hi: "दीवार के निशान के पास खड़े हों ताकि सिर और कंधे साफ़ दिखें।",
  },

  GATE_STEP_INTO_VIEW_BODY: {
    kind: "reject",
    en: "The whole body, from the top of the head to the heels, must be in the picture.",
    hi: "सिर के ऊपर से एड़ी तक पूरा शरीर तस्वीर में होना चाहिए।",
  }, // NEW-HI

  // NEW-HI
  GATE_FACE_CAMERA: {
    kind: "reject",
    en: "Stand facing the camera, shoulders square.",
    hi: "कैमरे की ओर मुँह करके, कंधे सीधे रखकर खड़े हों।",
  },

  GATE_NOT_UPRIGHT: {
    kind: "reject",
    en: "Stand up straight with the knees straight and the heels against the wall.",
    hi: "घुटने सीधे और एड़ियाँ दीवार से सटाकर सीधे खड़े हों।",
  }, // NEW-HI

  GATE_HEAD_CUT_OFF: {
    kind: "reject",
    en: "The top of the head was out of the picture. Move the phone back or tilt it up a little.",
    hi: "सिर का ऊपरी हिस्सा तस्वीर से बाहर था। फ़ोन पीछे करें या थोड़ा ऊपर झुकाएँ।",
  }, // NEW-HI

  GATE_HOLD_STILL: {
    kind: "reject",
    en: "The student moved. Stand still against the wall until the reading is taken.",
    hi: "विद्यार्थी हिल गया। रीडिंग पूरी होने तक दीवार से सटकर स्थिर खड़े रहें।",
  }, // NEW-HI

  GATE_WALL_MARK_MOVED_PHOTO: {
    kind: "reject",
    en: "A saved reference photo is in use, and it needs a YELLOW sticky note the camera can find live; a white sheet or the room was mistaken for it. Fix: tap 'Clear' on the saved photo, then '1-Tap Wall Mark' and tap the 150 cm line in the live picture (any colour works).",
    hi: "सहेजी गई संदर्भ फ़ोटो उपयोग में है, जिसके लिए कैमरे को लाइव में पीला स्टिकी नोट दिखना चाहिए; सफ़ेद शीट या कमरे को गलती से नोट समझा गया। उपाय: सहेजी फ़ोटो पर 'Clear' दबाएँ, फिर '1-Tap Wall Mark' दबाकर लाइव तस्वीर में 150 cm रेखा पर टैप करें (कोई भी रंग चलेगा)।",
  },

  GATE_WALL_MARK_MOVED: {
    kind: "reject",
    en: "The note seen now is not where the saved reference says it should be (the phone moved, or this is not the note). Tap '1-Tap Wall Mark' on the note, or retake the reference photo from this phone position.",
    hi: "अभी दिख रहा नोट सहेजे गए संदर्भ की जगह पर नहीं है (फ़ोन हिला है या यह नोट नहीं है)। नोट पर '1-Tap Wall Mark' दबाएँ, या इसी स्थिति से संदर्भ फ़ोटो दोबारा लें।",
  },

  GATE_PHONE_MOVED_MARK: {
    kind: "reject",
    en: "The phone was moved or turned after the wall mark was set, so the saved mark no longer matches this view. Put the phone back, or tap '1-Tap Wall Mark' on the note again.",
    hi: "निशान सेट करने के बाद फ़ोन हिला या घुमाया गया, इसलिए सहेजा निशान इस दृश्य से मेल नहीं खाता। फ़ोन वापस रखें, या नोट पर फिर से '1-Tap Wall Mark' दबाएँ।",
  },

  GATE_MARK_NOT_CONFIRMED: {
    kind: "reject",
    en: "The saved wall mark is only used while the camera can see it. Keep the note in view, or tap '1-Tap Wall Mark' on it in the live picture.",
    hi: "सहेजा गया निशान तभी इस्तेमाल होता है जब कैमरा उसे देख सके। नोट को फ्रेम में रखें, या लाइव तस्वीर में उस पर '1-Tap Wall Mark' दबाएँ।",
  },

  GATE_STAND_AT_MARK: {
    kind: "reject",
    en: "⏸ Timer paused while reaching for the phone (stand tall with your back against the wall next to the 150 cm mark!",
    hi: "⏸ फ़ोन छूते समय टाइमर रुका है) 150 सेमी निशान के पास दीवार से पीठ सटाकर सीधे खड़े हों!",
  },

  GATE_HEIGHT_OUT_OF_RANGE: {
    kind: "reject",
    en: "The wall mark gives {cm:0} cm, which is not a plausible height. Check that the note really is at {markCm} cm (measure with a tape) and set the mark again.",
    hi: "दीवार का निशान {cm:0} सेमी दे रहा है, जो संभव ऊँचाई नहीं है। जाँचें कि नोट सच में {markCm} सेमी पर है (टेप से नापें) और निशान फिर से सेट करें।",
  },

  GATE_FEET_BLOCKED: {
    kind: "reject",
    en: "The feet were hidden. Move anything in front of the feet, or move the phone so the heels are seen.",
    hi: "पैर छिपे हुए थे। पैरों के सामने की चीज़ हटाएँ, या फ़ोन ऐसे रखें कि एड़ियाँ दिखें।",
  }, // NEW-HI

  GATE_FEET_CUT_OFF: {
    kind: "reject",
    en: "The feet were out of the picture. Move the phone back a little.",
    hi: "पैर तस्वीर से बाहर थे। फ़ोन थोड़ा पीछे करें।",
  }, // NEW-HI

  GATE_LOOK_AHEAD: {
    kind: "reject",
    en: "The chin was up or down. The student must look straight ahead with the chin level.",
    hi: "ठुड्डी ऊपर या नीचे थी। विद्यार्थी सीधे सामने देखे और ठुड्डी सीधी रखे।",
  }, // NEW-HI

  // NEW-HI
  GATE_LEANING: {
    kind: "reject",
    en: "Stand straight with the weight on both feet.",
    hi: "दोनों पैरों पर वज़न रखकर सीधे खड़े हों।",
  },

  GATE_SITREACH_SIDE_PROFILE: {
    kind: "reject",
    en: "Camera at your side: shoulder, hip, knee, ankle, toes and hands visible.",
    hi: "कैमरा बगल में रखें: कंधा, कूल्हा, घुटना, टखना और हाथ दिखें।",
  },

  GATE_HANDS_NOT_VISIBLE: { kind: "reject", en: "Keep your reaching hands visible in frame.", hi: "अपने हाथ फ्रेम में रखें।" },

  GATE_NOT_SEATED: {
    kind: "reject",
    en: "Wrong posture/exercise: Sit flat on the floor with legs extended horizontally!",
    hi: "ज़मीन पर बैठकर पैर सीधे फैलाएँ (खड़े होने पर अमान्य)।",
  },

  GATE_LYING_FLAT: {
    kind: "reject",
    en: "Sit upright with legs extended forward for Sit & Reach.",
    hi: "सिट एंड रीच के लिए बैठकर आगे झुकें।",
  },

  GATE_FULL_BODY: {
    kind: "reject",
    en: "Shoulders, hips, knees and ankles must stay clearly in frame.",
    hi: "कंधे, कूल्हे, घुटने और टखने फ्रेम में रहें।",
  },

  GATE_FULL_BODY_SIDE: {
    kind: "reject",
    en: "Stand sideways (90° side profile) so shoulder, hip, knee and ankle stay clearly inside the frame.",
    hi: "कैमरे के सामने बगल से (90° साइड प्रोफ़ाइल) खड़े हों ताकि कंधा, कूल्हा, घुटना और टखना साफ़ दिखें।",
  },

  GATE_BJ_NOT_UPRIGHT: {
    kind: "reject",
    en: "Standing Broad Jump starts from an upright two-foot standing posture.",
    hi: "स्टैंडिंग ब्रॉड जंप सीधे खड़े होकर दोनों पैरों से किया जाता है।",
  },

  GATE_TURN_SIDEWAYS: {
    kind: "reject",
    en: "You are facing the camera! Turn 90° sideways so you jump across the screen (left-to-right or right-to-left).",
    hi: "आप कैमरे की ओर मुँह करके खड़े हैं! 90° बगल की ओर मुड़ें ताकि आप स्क्रीन के एक तरफ़ से दूसरी तरफ़ कूद सकें।",
  },

  GATE_NO_PERSON_NOTE: {
    kind: "reject",
    en: "✅ 150.0 cm wall note detected! Stand next to the note so your head is visible.",
    hi: "✅ 150.0 सेमी निशान मिल गया! नोट के पास खड़े हों।",
  },

  GATE_NO_PERSON: { kind: "reject", en: "No one was seen. Step into the picture.", hi: "कोई नहीं दिखा। तस्वीर में आएँ।" }, // NEW-HI

  GATE_MULTIPLE_PEOPLE: { kind: "reject", en: "Only the athlete may be in the frame.", hi: "फ्रेम में केवल एथलीट रहे।" },

  GATE_SITUP_SIDE_PROFILE: {
    kind: "reject",
    en: "Lie side-on to the camera: shoulder, hip, bent knees, and ankles must all be visible.",
    hi: "कैमरे की ओर बगल से लेटें: कंधा, कूल्हा, मुड़े घुटने और टखने साफ़ दिखने चाहिए।",
  }, // NEW-HI

  GATE_SITUP_STANDING: {
    kind: "reject",
    en: "Sit-Ups must be performed lying on the floor with knees bent (standing/vertical posture is rejected).",
    hi: "सिट-अप्स ज़मीन पर पीठ के बल लेटकर घुटने मोड़कर करें (खड़े होना अमान्य है)।",
  }, // NEW-HI

  HEIGHT_NO_READING: {
    kind: "reject",
    en: "No height reading in this recording: the body was seen but no height could be measured from it (the head top or the scale was not found in any frame). Stand against the wall, fully in view with the head clear, and measure again. This is a recording problem, not an attempt",
    hi: "इस रिकॉर्डिंग में ऊँचाई की कोई रीडिंग नहीं मिली: शरीर दिखा पर किसी फ़्रेम से ऊँचाई नापी नहीं जा सकी (सिर का ऊपरी भाग या स्केल नहीं मिला)। दीवार से सटकर, पूरे दिखते हुए और सिर खुला रखकर फिर से नापें। यह रिकॉर्डिंग की समस्या है, प्रयास नहीं गिना जाएगा",
  }, // NEW-HI

  HEIGHT_UNSTEADY: {
    kind: "reject",
    en: "The readings changed by {spread:2} cm, more than the {maxCm:1} cm allowed. Stand still against the wall and record again.",
    hi: "रीडिंग {spread:2} सेमी बदली, जो अनुमत {maxCm:1} सेमी से ज़्यादा है। दीवार से सटकर स्थिर खड़े रहें और दोबारा रिकॉर्ड करें।",
  }, // NEW-HI

  SITREACH_NO_REACH: {
    kind: "reject",
    en: "Sitting upright without reaching: Bend your torso forward (≤78°) and slide both hands past your knees toward your toes.",
    hi: "बिना झुके बैठे हैं: कमर से आगे झुकें और दोनों हाथों को घुटनों से आगे पंजों की ओर बढ़ाएँ।",
  },

  SITREACH_SITTING_STILL: {
    kind: "reject",
    en: "No forward reach movement detected (less than {minCm:1} cm). Start seated, slide your hands forward along the scale, and hold your maximum reach for 1–2s.",
    hi: "आगे झुकने की गति नहीं मिली ({minCm:1} सेमी से कम)। बैठकर हाथों को आगे पंजों की ओर बढ़ाएँ और 1–2 सेकंड रोकें।",
  },

  SITREACH_HOLD_NOT_HELD: {
    kind: "reject",
    en: "SAI rule: reach forward smoothly and hold your farthest reach steady for 2 seconds. No steady 2-second hold was found (bouncing, or moving the whole time).",
    hi: "SAI नियम: धीरे आगे झुकें और सबसे दूर की पहुँच को 2 सेकंड स्थिर रखें। 2 सेकंड का स्थिर ठहराव नहीं मिला (झटका, या लगातार हिलना)।",
    foul: true,
  },

  SITREACH_KNEES: {
    kind: "reject",
    en: "Attempt nullified: Knees bent or lifted off the floor during reach ({kneeDeg:0}°, must stay flat ≥165°).",
    hi: "फाउल: पहुँचते समय घुटने मुड़ गए या ज़मीन से उठ गए ({kneeDeg:0}°, ≥165° आवश्यक)।",
    foul: true,
  },

  SITREACH_UNEVEN_REACH: {
    kind: "reject",
    en: "SAI Rule Foul: Both hands must be placed on top of each other or side-by-side (hand offset {offsetCm:1} cm > 5 cm).",
    hi: "SAI नियम उल्लंघन: दोनों हाथ एक-दूसरे के ऊपर या बराबर में होने चाहिए (हाथों का अंतर {offsetCm:1} cm, 5 cm से अधिक)।",
    foul: true,
  }, // NEW-HI
};
