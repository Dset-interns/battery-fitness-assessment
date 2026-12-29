// Texts: why a result is amber, from what the measurement itself saw.

/** @satisfies {Record<string, import("../reasons.js").Entry>} */
export const AMBER_MEASURING = {
  // ---- Why a result is amber: what the measurement itself saw ----
  NOT_SIDE_ON: {
    kind: "reason",
    en: "The athlete was side-on in only {share:pct}% of the frames. Next time: keep one shoulder towards the phone from line 1 until landing",
    hi: "एथलीट केवल {share:pct}% तस्वीरों में बगल से दिखा। अगली बार: रेखा 1 से उतरने तक एक कंधा फ़ोन की ओर रखें",
  }, // NEW-HI

  CROSS_CHECK_DISAGREE: {
    kind: "reason",
    en: "The hand and the feet did not rise by a matching amount, so one of them was read wrongly or the body was not stretched. Next time: arm fully stretched at line 1, legs straight in the air, hand as high as possible at the top",
    hi: "हाथ और पैर मेल खाती ऊँचाई तक नहीं उठे, यानी एक की रीडिंग ग़लत है या शरीर तना नहीं था। अगली बार: रेखा 1 पर हाथ पूरा तना, हवा में पैर सीधे, शिखर पर हाथ जितना ऊँचा हो सके",
  }, // NEW-HI

  NO_TAPE_REFERENCE: {
    kind: "reason",
    en: "No scale reference in the frame: the scale comes from the athlete's height, {cm:1} cm (Height test), so the result is amber",
    hi: "फ़्रेम में स्केल का संदर्भ नहीं: स्केल एथलीट की ऊँचाई {cm:1} cm (ऊँचाई टेस्ट) से लिया गया, इसलिए नतीजा पीला है",
  }, // NEW-HI

  NO_TAPE_REFERENCE_AGE: {
    kind: "reason",
    en: "No scale reference in the frame: the scale comes from the height for the athlete's age, {cm:0} cm (Height not measured yet), so the result is amber",
    hi: "फ़्रेम में स्केल का संदर्भ नहीं: स्केल एथलीट की आयु की ऊँचाई {cm:0} cm से लिया गया (ऊँचाई अभी मापी नहीं गई), इसलिए नतीजा पीला है",
  }, // NEW-HI

  TRAVEL_DISAGREE: {
    kind: "reason",
    en: "The toe and heel points disagree with how far the body travelled, so the confidence is lowered",
    hi: "पंजे और एड़ी के बिंदु शरीर की चली दूरी से मेल नहीं खाते, इसलिए विश्वसनीयता घटाई गई",
  }, // NEW-HI

  FINISH_FROM_MOTION_CENTRE: {
    kind: "reason",
    en: "The finish was read from the motion centre, not the torso, because {why:code}; capped at amber",
    hi: "फ़िनिश धड़ के बजाय गति के केंद्र से पढ़ा गया, क्योंकि {why:code}; पीले पर सीमित",
  }, // NEW-HI

  HAND_HELD: {
    kind: "reason",
    en: "Hand-held: the camera moved {camPct:1}% of the frame, so the result may be less accurate",
    hi: "फ़ोन हाथ में था: कैमरा फ़्रेम का {camPct:1}% हिला, इसलिए नतीजा कम सटीक हो सकता है",
  }, // NEW-HI

  FRAME_TIME_HIGH: {
    kind: "reason",
    en: "Slow analysis: {frameMs:2} ms per frame, over the {maxMs} ms allowed for a green result",
    hi: "धीमा विश्लेषण: प्रति फ़्रेम {frameMs:2} ms, हरे नतीजे के लिए अनुमत {maxMs} ms से अधिक",
  }, // NEW-HI

  TRACKING_GAPS: {
    kind: "reason",
    en: "{gaps} tracking gaps, over the {maxGaps} allowed for a green result",
    hi: "{gaps} ट्रैकिंग अंतराल, हरे नतीजे के लिए अनुमत {maxGaps} से अधिक",
  }, // NEW-HI

  TIMING_PICTURE_FROZE: {
    kind: "reason",
    en: "The picture froze for {forSec:1} s during the run, so the finish may have been missed and the time may be wrong. Record again",
    hi: "दौड़ के दौरान तस्वीर {forSec:1} सेकंड रुक गई, इसलिए फ़िनिश छूट सकती है और समय गलत हो सकता है। दोबारा रिकॉर्ड करें",
  }, // NEW-HI

  START_SIGNAL_WEAK: {
    kind: "reason",
    en: "The start signal was only {ratio:2} times the noise, under the {minRatio:1} times needed for a green result",
    hi: "शुरुआत का संकेत शोर का केवल {ratio:2} गुना था, हरे नतीजे के लिए {minRatio:1} गुना चाहिए",
  }, // NEW-HI

  LAPS_UNEVEN: {
    kind: "reason",
    en: "The lap times were uneven, so the result is amber",
    hi: "चक्करों के समय असमान थे, इसलिए नतीजा पीला है",
  }, // NEW-HI

  SHUTTLE_LINES_UNVERIFIED: {
    kind: "reason",
    en: "Touching the lines cannot be verified from video, so the result is amber",
    hi: "रेखाओं को छूना वीडियो से जाँचा नहीं जा सकता, इसलिए नतीजा पीला है",
  },

  BALL_BEYOND_MARKER: {
    kind: "reason",
    en: "The ball landed beyond the marker, so an extended scale was used",
    hi: "गेंद मार्कर से आगे गिरी, इसलिए बढ़ाया हुआ स्केल उपयोग हुआ",
  }, // NEW-HI

  BALL_SPARSE_TRACKING: {
    kind: "reason",
    en: "The ball was tracked on only a few points near the landing",
    hi: "गिरने की जगह के पास गेंद केवल कुछ बिंदुओं पर ट्रैक हुई",
  }, // NEW-HI

  HEIGHT_NO_REFERENCE: {
    kind: "reason",
    en: "Not every reading was measured against the A4 sheet, so the result is amber",
    hi: "हर माप A4 शीट से नहीं लिया गया, इसलिए नतीजा पीला है",
  }, // NEW-HI

  HEIGHT_SPREAD: {
    kind: "reason",
    en: "The height readings varied by {spread:2} cm, over the {maxCm:1} cm allowed for a green result",
    hi: "ऊँचाई की रीडिंग में {spread:2} cm का अंतर रहा, हरे नतीजे के लिए अनुमत {maxCm:1} cm से अधिक",
  }, // NEW-HI

  HEIGHT_HEAD_ROLL: {
    kind: "reason",
    en: "The head was tilted by {roll:2} degrees, over the {maxDeg} degrees allowed for a green result",
    hi: "सिर {roll:2} डिग्री झुका था, हरे नतीजे के लिए अनुमत {maxDeg} डिग्री से अधिक",
  }, // NEW-HI

  HEIGHT_POSTURE_UNVERIFIED: {
    kind: "reason",
    en: "The legs were not in view, so the standing posture could not be checked",
    hi: "पैर फ़्रेम में नहीं थे, इसलिए सीधे खड़े होने की जाँच नहीं हो सकी",
  }, // NEW-HI

  // Height: the head top and the head checks (Step 2, J-B). KHOJ Test 1: the ruler "touches the vertex of the head".
  HEIGHT_VERTEX_ESTIMATED: {
    kind: "reason",
    en: "The top of the head was estimated from body proportions, not measured on the person outline, so the result is amber",
    hi: "सिर का ऊपरी बिंदु व्यक्ति की रूपरेखा से मापा नहीं गया, शरीर के अनुपात से अनुमानित है, इसलिए नतीजा पीला है",
  }, // NEW-HI

  HEIGHT_VERTEX_DISAGREE: {
    kind: "reason",
    en: "The top of the head on the person outline differs by {diffCm:1} cm from the body-proportion estimate, over the {maxCm:1} cm allowed for a green result (hair, a hat or a bad outline?)",
    hi: "व्यक्ति की रूपरेखा पर सिर का ऊपरी बिंदु शरीर-अनुपात के अनुमान से {diffCm:1} cm अलग है, हरे नतीजे के लिए अनुमत {maxCm:1} cm से अधिक (बाल, टोपी या खराब रूपरेखा?)",
  }, // NEW-HI

  HEIGHT_SCALE_FROM_ATHLETE: {
    kind: "reason",
    en: "The scale was set from the athlete's own typed height, not from a wall mark, tape or marker, so the reading is not an independent measurement and the result is amber",
    hi: "स्केल एथलीट की स्वयं दर्ज ऊँचाई से तय किया गया, दीवार के निशान, टेप या मार्कर से नहीं, इसलिए यह स्वतंत्र माप नहीं है और नतीजा पीला है",
  }, // NEW-HI

  HEIGHT_HEAD_ROLL_UNVERIFIED: {
    kind: "reason",
    en: "The ears were not in view, so the head tilt could not be checked",
    hi: "कान फ़्रेम में नहीं थे, इसलिए सिर के झुकाव की जाँच नहीं हो सकी",
  }, // NEW-HI

  HEIGHT_EYES_NOT_SEEN: {
    kind: "reason",
    en: "The eyes were not in view, so the nose was used to place the head and the top of the head is less certain",
    hi: "आँखें फ़्रेम में नहीं थीं, इसलिए सिर की स्थिति नाक से ली गई और सिर का ऊपरी बिंदु कम निश्चित है",
  }, // NEW-HI

  HEIGHT_CLIP_NOT_READ: {
    kind: "reason",
    en: "The recording could not be read a second time, so nothing confirms this height",
    hi: "रिकॉर्डिंग दूसरी बार पढ़ी नहीं जा सकी, इसलिए इस ऊँचाई की पुष्टि नहीं हुई",
  }, // NEW-HI

  HEIGHT_SHEET_NOT_SEEN: {
    kind: "reason",
    en: "Second reading: the A4 sheet was found in only {seen:0} of {total:0} pictures. Give it more light and keep it uncovered",
    hi: "दूसरी जाँच: A4 शीट {total:0} में से केवल {seen:0} तस्वीरों में मिली। उस पर रोशनी बढ़ाएँ और उसे ढकने न दें",
  }, // NEW-HI

  HEIGHT_SHEET_VARIES: {
    kind: "reason",
    en: "Second reading: the length of the A4 sheet changed by {pct:1} %, more than the {maxPct:0} % allowed. Fix the sheet flat on the wall and keep the phone still",
    hi: "दूसरी जाँच: A4 शीट की लंबाई {pct:1} % बदली, अनुमत {maxPct:0} % से अधिक। शीट को दीवार पर सपाट चिपकाएँ और फ़ोन स्थिर रखें",
  }, // NEW-HI

  HEIGHT_GROUND_UNSURE: {
    kind: "reason",
    en: "Second reading: the line where the wall meets the floor was not clear, so the ground line is not confirmed",
    hi: "दूसरी जाँच: दीवार और फ़र्श के मिलने की रेखा साफ़ नहीं दिखी, इसलिए ज़मीन की रेखा की पुष्टि नहीं हुई",
  }, // NEW-HI

  HEIGHT_REREAD_DIFFERS: {
    kind: "reason",
    en: "The second reading of the recording differs by {diffCm:1} cm, more than the {maxCm:0} cm allowed for a green result",
    hi: "रिकॉर्डिंग की दूसरी जाँच में {diffCm:1} cm का अंतर है, हरे नतीजे के लिए अनुमत {maxCm:0} cm से अधिक",
  }, // NEW-HI

  HEIGHT_PHONE_TURNED_LITTLE: {
    kind: "reason",
    en: "The phone was turned a little to one side: this changes the height by about {cm:1} cm. Point it straight at the wall",
    hi: "फ़ोन थोड़ा एक तरफ़ मुड़ा था: इससे ऊँचाई लगभग {cm:1} cm बदलती है। उसे सीधे दीवार की ओर रखें",
  }, // NEW-HI

  HEIGHT_TURN_UNKNOWN: {
    kind: "reason",
    en: "It could not be seen whether the phone was turned to one side, which could change the height by up to about {cm:1} cm. Put the A4 sheet close beside the athlete",
    hi: "यह नहीं दिखा कि फ़ोन एक तरफ़ मुड़ा था या नहीं, जिससे ऊँचाई लगभग {cm:1} cm तक बदल सकती है। A4 शीट को एथलीट के बिल्कुल पास लगाएँ",
  }, // NEW-HI

  HEIGHT_NEAR_EDGE: {
    kind: "reason",
    en: "The athlete stood near the edge of the picture, where the lens is less exact. Stand nearer the middle",
    hi: "एथलीट तस्वीर के किनारे के पास था, जहाँ लेंस कम सटीक होता है। बीच के पास खड़े हों",
  }, // NEW-HI

  HEIGHT_SHEET_WRONG: {
    kind: "reject",
    en: "Not saved: the shape measured is not that of an A4 sheet, so the scale would be wrong. Fix a flat, whole A4 sheet upright on the wall and record again.",
    hi: "सहेजा नहीं गया: मापी गई आकृति A4 शीट की नहीं है, इसलिए स्केल गलत होता। पूरी A4 शीट दीवार पर सपाट और सीधी चिपकाएँ और दोबारा रिकॉर्ड करें।",
  }, // NEW-HI

  HEIGHT_REREAD_MISMATCH: {
    kind: "reject",
    en: "Not saved: the second reading of the recording differs by {diffCm:1} cm, more than the {maxCm:0} cm allowed. Stand still against the wall and record again.",
    hi: "सहेजा नहीं गया: रिकॉर्डिंग की दूसरी जाँच में {diffCm:1} cm का अंतर है, अनुमत {maxCm:0} cm से अधिक। दीवार से सटकर स्थिर खड़े रहें और दोबारा रिकॉर्ड करें।",
  }, // NEW-HI

  HEIGHT_PHONE_TURNED: {
    kind: "reject",
    en: "Not saved: the phone was turned to one side, which changes the height by about {cm:1} cm (at most {maxCm:0} cm). Point the phone straight at the wall, put the A4 sheet close beside the athlete, and record again.",
    hi: "सहेजा नहीं गया: फ़ोन एक तरफ़ मुड़ा था, जिससे ऊँचाई लगभग {cm:1} cm बदलती है (अधिकतम {maxCm:0} cm)। फ़ोन को सीधे दीवार की ओर रखें, A4 शीट को एथलीट के पास लगाएँ और दोबारा रिकॉर्ड करें।",
  }, // NEW-HI

  SITREACH_NO_REFERENCE: {
    kind: "reason",
    en: "The athlete's height has not been measured, so the size is taken from a typical height for the age. Do the Height test first",
    hi: "एथलीट की ऊँचाई नापी नहीं गई, इसलिए माप उम्र की सामान्य ऊँचाई से लिया गया। पहले ऊँचाई टेस्ट करें",
  }, // NEW-HI

  KNEE_OVER: {
    kind: "reason",
    en: "Knees at {kneeDeg:0}° (over {limit}°), flagged; the reps still counted",
    hi: "घुटने {kneeDeg:0}° ({limit}° से अधिक, चिह्नित; सिट-अप गिने गए)",
  },

  MANUAL_OVERRIDE: {
    kind: "reason",
    en: "Typed in by hand for a test the camera measures, so the result is amber",
    hi: "कैमरे से मापे जाने वाले टेस्ट का मान हाथ से दर्ज किया गया, इसलिए नतीजा पीला है",
  }, // NEW-HI

  LEGACY_TEXT: {
    kind: "reason",
    en: "Saved by an earlier version of the app; its original wording is kept with the record",
    hi: "ऐप के पुराने संस्करण में सहेजा गया; उसके मूल शब्द रिकॉर्ड के साथ रखे हैं",
  }, // NEW-HI
};
