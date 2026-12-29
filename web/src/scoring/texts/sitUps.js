// Texts: sit-ups.

/** @satisfies {Record<string, import("../reasons.js").Entry>} */
export const SIT_UPS = {
  // ---- Sit-ups: a rule check that could not be done is amber with one of these (STEP2 job situps; Hindi not yet
  // read by a native speaker) ----
  SITUP_2A_UNVERIFIED: {
    kind: "reason",
    en: "Rule 2a (hands clasped behind the neck) could not be checked on {reps} counted sit-ups: the wrist and ear were seen in under {minShare:pct}% of their frames, so the result is amber",
    hi: "नियम 2a (हाथ गर्दन के पीछे) {reps} गिने गए सिट-अप पर जाँचा नहीं जा सका: उनके {minShare:pct}% से कम फ़्रेम में कलाई और कान दिखे, इसलिए नतीजा पीला है",
  }, // NEW-HI

  SITUP_2B_UNVERIFIED: {
    kind: "reason",
    en: "Rule 2b (elbows forward, no push-off) could not be checked on {reps} counted sit-ups: the elbow or the floor line was not seen well enough, so the result is amber",
    hi: "नियम 2b (कोहनी आगे, ज़मीन से धक्का नहीं) {reps} गिने गए सिट-अप पर जाँचा नहीं जा सका: कोहनी या ज़मीन की रेखा ठीक से नहीं दिखी, इसलिए नतीजा पीला है",
  }, // NEW-HI

  SITUP_2C_UNVERIFIED: {
    kind: "reason",
    en: "Rule 2c (elbows back flat on the floor) could not be checked on {reps} counted sit-ups: the elbow or the floor line was not seen at the end of the sit-up, so the result is amber",
    hi: "नियम 2c (कोहनी ज़मीन पर सीधी वापस) {reps} गिने गए सिट-अप पर जाँचा नहीं जा सका: सिट-अप के अंत में कोहनी या ज़मीन की रेखा नहीं दिखी, इसलिए नतीजा पीला है",
  }, // NEW-HI

  SITUP_HEEL_GAP: {
    kind: "reason",
    en: "Heels {gapCm:1} cm from the buttocks at the start (over {limit} cm), flagged; the sit-ups still counted",
    hi: "शुरुआत में एड़ियाँ नितंब से {gapCm:1} cm दूर ({limit} cm से अधिक), चिह्नित; सिट-अप फिर भी गिने गए",
  }, // NEW-HI

  SITUP_HEEL_GAP_UNVERIFIED: {
    kind: "reason",
    en: "The distance of the heels from the buttocks at the start could not be checked: {why:code}, so the result is amber",
    hi: "शुरुआत में एड़ियों की नितंब से दूरी जाँची नहीं जा सकी: {why:code}, इसलिए नतीजा पीला है",
  }, // NEW-HI

  SITUP_FRAMES_MISSING: {
    kind: "reason",
    en: "Only {share:pct}% of the frames after 'go' had a usable pose (at least {minShare:pct}% are needed), so some sit-ups or fouls may have been missed; the result is amber",
    hi: "'शुरू' के बाद केवल {share:pct}% फ़्रेम में उपयोगी पोज़ था (कम से कम {minShare:pct}% चाहिए), इसलिए कुछ सिट-अप या फाउल छूट सकते हैं; नतीजा पीला है",
  }, // NEW-HI

  SITUP_WHY_HEEL_HIDDEN: { kind: "part", en: "the heel was not seen", hi: "एड़ी नहीं दिखी" }, // NEW-HI

  SITUP_WHY_NO_SCALE: {
    kind: "part",
    en: "there is no measured height for this athlete from this session (measure Height with the camera first; a typed height does not count)",
    hi: "इस सत्र में इस एथलीट की कैमरे से मापी गई ऊँचाई नहीं है (पहले कैमरे से ऊँचाई मापें; हाथ से दर्ज ऊँचाई नहीं गिनी जाती)",
  }, // NEW-HI

  SITUP_WHY_NO_BUTTOCK: {
    kind: "part",
    en: "the back of the body (the buttocks) could not be found in the body outline",
    hi: "शरीर की रूपरेखा में शरीर का पिछला भाग (नितंब) नहीं मिला",
  }, // NEW-HI

  INCOMPLETE_REP: {
    kind: "part",
    en: "incomplete sit-up: the elbows did not reach the knees (not counted; not a rule foul)",
    hi: "अधूरा सिट-अप: कोहनी घुटनों तक नहीं पहुँची (गिना नहीं गया; नियम का फाउल नहीं)",
  }, // NEW-HI

  REP_INCOMPLETE: {
    kind: "audit",
    en: "Rep #{n}: not counted, incomplete (the elbows did not reach the knees)",
    hi: "रेप #{n}: गिना नहीं गया, अधूरा (कोहनी घुटनों तक नहीं पहुँची)",
  }, // NEW-HI

  SITUP_INCOMPLETE_UNVERIFIED: {
    kind: "reason",
    en: "Whether the elbows reached the knees could not be checked on {reps} counted sit-ups: the elbow was not seen well enough, so the result is amber",
    hi: "{reps} गिने गए सिट-अप पर यह नहीं जाँचा जा सका कि कोहनी घुटनों तक पहुँची या नहीं: कोहनी ठीक से नहीं दिखी, इसलिए नतीजा पीला है",
  }, // NEW-HI

  SITUP_ALL_INCOMPLETE: {
    kind: "reject",
    en: "0/{reps} counted: no sit-up was complete (the elbows did not reach the knees; see the rep list)",
    hi: "0/{reps} गिने गए: कोई सिट-अप पूरा नहीं हुआ (कोहनी घुटनों तक नहीं पहुँची; रेप सूची देखें)",
    foul: true,
  }, // NEW-HI (the athlete's own failure: it uses the attempt, like SITUP_ALL_FOULED)

  FOUL_2B_FORWARD: { kind: "part", en: "elbows did not come forward past the shoulder", hi: "कोहनी कंधे से आगे नहीं आई" }, // NEW-HI

  REP_VALID_UNVERIFIED: {
    kind: "audit",
    en: "Rep #{n}: counted · flat {flatDeg:0}° → curl {curlDeg:0}° (knee {kneeDeg:0}°) · could not be checked: {rules:code: ; }",
    hi: "रेप #{n}: गिना गया · सीधा {flatDeg:0}° → कर्ल {curlDeg:0}° (घुटना {kneeDeg:0}°) · जाँचा नहीं जा सका: {rules:code: ; }",
  }, // NEW-HI

  SITUP_CHECK_2A: { kind: "part", en: "rule 2a (hands behind the neck)", hi: "नियम 2a (हाथ गर्दन के पीछे)" }, // NEW-HI

  // NEW-HI
  SITUP_CHECK_2B: {
    kind: "part",
    en: "rule 2b (elbows forward, no push-off)",
    hi: "नियम 2b (कोहनी आगे, ज़मीन से धक्का नहीं)",
  },

  SITUP_CHECK_2C: { kind: "part", en: "rule 2c (elbows back flat)", hi: "नियम 2c (कोहनी ज़मीन पर सीधी वापस)" }, // NEW-HI

  // NEW-HI
  SITUP_CHECK_INCOMPLETE: { kind: "part", en: "whether the elbows reached the knees", hi: "कोहनी घुटनों तक पहुँची या नहीं" },

  // Sit-ups read again from the recording (28 Dec 2026): src/tests/sit-ups/result.js. {list}: the numbers of
  // the sit-ups, as under their pictures.
  SITUP_HANDS_UNSURE: {
    kind: "reason",
    en: "Sit-up {list}: not sure whether the hands stayed behind the neck; counted, look at the picture. Next time: keep the fingers clasped",
    hi: "सिट-अप {list}: पक्का नहीं कि हाथ गर्दन के पीछे रहे; गिना गया, तस्वीर देखें। अगली बार: उँगलियाँ फँसाए रखें",
  }, // NEW-HI

  SITUP_PUSH_UNSURE: {
    kind: "reason",
    en: "Sit-up {list}: not sure whether an elbow pushed off the floor; counted, look at the picture. Next time: lift the elbows together with the back",
    hi: "सिट-अप {list}: पक्का नहीं कि कोहनी से ज़मीन को धक्का दिया या नहीं; गिना गया, तस्वीर देखें। अगली बार: कोहनियाँ पीठ के साथ उठाएँ",
  }, // NEW-HI

  SITUP_REACH_UNSURE: {
    kind: "reason",
    en: "Sit-up {list}: not sure whether the elbows touched the knees; counted, look at the picture. Next time: come up until they touch",
    hi: "सिट-अप {list}: पक्का नहीं कि कोहनियाँ घुटनों से छुईं; गिना गया, तस्वीर देखें। अगली बार: छूने तक ऊपर आएँ",
  }, // NEW-HI

  SITUP_BACK_UNSURE: {
    kind: "reason",
    en: "Sit-up {list}: not sure whether the back came down flat; counted, look at the picture. Next time: lay the shoulders right down",
    hi: "सिट-अप {list}: पक्का नहीं कि पीठ पूरी सीधी लौटी; गिना गया, तस्वीर देखें। अगली बार: कंधे पूरे ज़मीन पर रखें",
  }, // NEW-HI

  SITUP_ELBOWS_UNSURE: {
    kind: "reason",
    en: "Sit-up {list}: not sure whether the elbows came back to the floor; counted, look at the picture. Next time: touch the floor with the elbows",
    hi: "सिट-अप {list}: पक्का नहीं कि कोहनियाँ ज़मीन पर लौटीं; गिना गया, तस्वीर देखें। अगली बार: कोहनियों से ज़मीन छुएँ",
  }, // NEW-HI

  SITUP_COUNT_DIFFERS: {
    kind: "reason",
    en: "The movement in the picture shows {picture} sit-ups, the body {body}: check the pictures. Next time: nobody else moves near the athlete",
    hi: "तस्वीर की हरकत {picture} सिट-अप बताती है, शरीर {body}: तस्वीरें जाँचें। अगली बार: एथलीट के पास कोई और न हिले",
  }, // NEW-HI

  SITUP_COUNT_NOT_READ: {
    kind: "reason",
    en: "The sit-ups could not be counted a second time from the movement in the picture. Next time: more light, and the phone still on its stand",
    hi: "तस्वीर की हरकत से दूसरी गिनती नहीं हो सकी। अगली बार: ज़्यादा रोशनी, और फ़ोन स्टैंड पर स्थिर",
  }, // NEW-HI

  SITUP_CLIP_NOT_READ: {
    kind: "reason",
    en: "The recording could not be read again picture by picture: this is the live count. Next time: hold the phone still on its stand and record again",
    hi: "रिकॉर्डिंग तस्वीर-दर-तस्वीर दोबारा नहीं पढ़ी जा सकी: यह सीधी गिनती है। अगली बार: फ़ोन स्टैंड पर स्थिर रखें और फिर रिकॉर्ड करें",
  }, // NEW-HI

  SITUP_NOT_READY: {
    kind: "reject",
    en: "There was no 'go': the athlete was not seen lying flat, knees bent, hands behind the neck. Next time: lie ready side-on to the phone and wait for 'go'",
    hi: "'शुरू' नहीं हुआ: एथलीट सीधा लेटा, घुटने मुड़े, हाथ गर्दन के पीछे नहीं दिखा। अगली बार: फ़ोन की ओर बगल से तैयार लेटें और 'शुरू' का इंतज़ार करें",
  }, // NEW-HI

  SITUP_NONE_SEEN: {
    kind: "reject",
    en: "No sit-up was seen after 'go'. Next time: whole body in the picture, from flat on the back up to the knees and back",
    hi: "'शुरू' के बाद कोई सिट-अप नहीं दिखा। अगली बार: पूरा शरीर तस्वीर में, सीधे लेटने से घुटनों तक और वापस",
  }, // NEW-HI

  FOUL_2C_BACK: { kind: "part", en: "the back did not come down flat", hi: "पीठ सीधी वापस नहीं आई" }, // NEW-HI

  REP_UNSURE: {
    kind: "audit",
    en: "Rep #{n}: counted, not sure: {fouls:code: · }",
    hi: "रेप #{n}: गिना गया, पक्का नहीं: {fouls:code: · }",
  }, // NEW-HI

  METHOD_SITUPS_CLIP: {
    kind: "method",
    en: "Read again from the recording, {windowSec} s: {counted} of {reps} sit-ups counted. Clear fouls are not counted",
    hi: "रिकॉर्डिंग से दोबारा पढ़ा गया, {windowSec} सेकंड: {reps} में से {counted} सिट-अप गिने गए। साफ़ फाउल नहीं गिने जाते",
  }, // NEW-HI
};
