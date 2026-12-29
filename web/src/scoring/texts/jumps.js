// Texts: the broad jump's take-off line and the vertical jump.

/** @satisfies {Record<string, import("../reasons.js").Entry>} */
export const JUMPS = {
  // ---- Standing Broad Jump take-off line and Standing Vertical Jump heels (job jumps, KHOJ Tests 4 and 5) ---- A
  // check that cannot be done is amber with a reason (never a silent pass); only a clear toe over the line is a
  // rejection, and a foul.
  BJ_TOE_OVER_LINE: {
    kind: "reject",
    en: "SAI Rule Foul: your toe was {cm:1} cm over the take-off line at take-off. Stand with both toes behind the line, then jump.",
    hi: "SAI नियम उल्लंघन: कूदते समय आपका पंजा टेक-ऑफ़ रेखा से {cm:1} cm आगे था। दोनों पंजे रेखा के पीछे रखकर खड़े हों, फिर कूदें।",
    foul: true,
  }, // NEW-HI

  TAKEOFF_LINE_NOT_SET: {
    kind: "reason",
    en: "The take-off line was not set on the screen, so the distance is measured from the athlete's lead toe, not from the line, and a toe over the line cannot be checked: the result is amber",
    hi: "टेक-ऑफ़ रेखा स्क्रीन पर तय नहीं की गई, इसलिए दूरी रेखा से नहीं बल्कि एथलीट के आगे वाले पंजे से मापी गई और रेखा के आगे पंजा होने की जाँच नहीं हो सकी: नतीजा पीला है",
  }, // NEW-HI

  TAKEOFF_LINE_UNVERIFIED: {
    kind: "reason",
    en: "The take-off line cannot be trusted (the phone moved since the line was set, the picture could not be compared, or the line is far from the athlete), so the distance is measured from the athlete's lead toe and a toe over the line is not checked: the result is amber",
    hi: "टेक-ऑफ़ रेखा पर भरोसा नहीं किया जा सकता (रेखा तय करने के बाद फ़ोन हिला, तस्वीर की तुलना नहीं हो सकी, या रेखा एथलीट से बहुत दूर है), इसलिए दूरी आगे वाले पंजे से मापी गई और रेखा के आगे पंजा होने की जाँच नहीं हुई: नतीजा पीला है",
  }, // NEW-HI

  BJ_TOE_NEAR_LINE: {
    kind: "reason",
    en: "The lead toe was {cm:1} cm over the take-off line, within the {tolCm:1} cm that the pose reading can be wrong by, so a foul cannot be told from a reading error: the result is amber, check the recording",
    hi: "आगे वाला पंजा टेक-ऑफ़ रेखा से {cm:1} cm आगे था, यह {tolCm:1} cm की उस सीमा के भीतर है जितनी पोज़ रीडिंग गलत हो सकती है, इसलिए फाउल और रीडिंग की गलती में फ़र्क नहीं किया जा सकता: नतीजा पीला है, रिकॉर्डिंग जाँचें",
  }, // NEW-HI

  BJ_TOE_OVER_UNSURE: {
    kind: "reason",
    en: "The lead toe read {cm:1} cm over the take-off line at take-off, but not in enough of the frames before take-off to be sure it was more than the {tolCm:1} cm that the pose reading can be wrong by (a foul needs three quarters of them), so it is not rejected: the result is amber, check the recording",
    hi: "आगे वाला पंजा टेक-ऑफ़ रेखा से {cm:1} cm आगे दिखा, पर कूदने से पहले के इतने फ्रेमों में नहीं कि पक्का हो सके कि यह पोज़ रीडिंग की {tolCm:1} cm की संभावित गलती से अधिक था (फाउल के लिए तीन-चौथाई फ्रेम चाहिए), इसलिए अस्वीकार नहीं किया गया: नतीजा पीला है, रिकॉर्डिंग जाँचें",
  }, // NEW-HI

  BJ_FAR_TOE_OVER_LINE: {
    kind: "reason",
    en: "The toe of the foot further from the camera reads {cm:1} cm over the take-off line. That foot is further from the lens, so its toe can read over the line when the camera is not square to the line; only the toe nearer the camera counts for a foul, so this is not rejected: the result is amber, check the recording",
    hi: "कैमरे से दूर वाले पैर का पंजा टेक-ऑफ़ रेखा से {cm:1} cm आगे दिख रहा है। वह पैर लेंस से दूर है, इसलिए कैमरा रेखा के सीधा न होने पर उसका पंजा रेखा के आगे दिख सकता है; फाउल केवल कैमरे के पास वाले पंजे पर तय होता है, इसलिए इसे अस्वीकार नहीं किया गया: नतीजा पीला है, रिकॉर्डिंग देखें",
  }, // NEW-HI

  BJ_TOE_NOT_SEEN: {
    kind: "reason",
    en: "The toe of the foot nearer the camera was not seen before take-off, so whether it was over the line cannot be checked: the result is amber",
    hi: "कूदने से पहले कैमरे के पास वाले पैर का पंजा दिखाई नहीं दिया, इसलिए रेखा के आगे पंजा होने की जाँच नहीं हो सकी: नतीजा पीला है",
  }, // NEW-HI

  BJ_HEEL_NOT_SEEN: {
    kind: "reason",
    en: "The heels were not seen at landing, so the ankle stood in for the heel and the distance is only approximate: the result is amber",
    hi: "उतरते समय एड़ियाँ दिखाई नहीं दीं, इसलिए एड़ी की जगह टखना लिया गया और दूरी केवल अनुमानित है: नतीजा पीला है",
  }, // NEW-HI

  BJ_STEPBACK_UNSURE: {
    kind: "reason",
    en: "After landing the rear ankle read {cm:1} cm back of where it landed for part of the next 1.5 seconds. That is under the limit for a foul, so it is not rejected, but a step back cannot be ruled out: the result is amber, check the recording",
    hi: "उतरने के बाद अगले 1.5 सेकंड के कुछ हिस्से में पिछला टखना जहाँ उतरा था उससे {cm:1} cm पीछे दिखा। यह फाउल की सीमा से कम है, इसलिए अस्वीकार नहीं किया गया, पर पीछे हटने की संभावना से इनकार नहीं किया जा सकता: नतीजा पीला है, रिकॉर्डिंग जाँचें",
  }, // NEW-HI

  BJ_WALKUP_UNSURE: {
    kind: "reason",
    en: "Just before take-off the ankle read {cm:1} cm forward of its take-off place for part of the last 1.5 seconds. That is under the limit for a walk-up foul, so it is not rejected, but a step before the jump cannot be ruled out: the result is amber, check the recording",
    hi: "कूदने से ठीक पहले के 1.5 सेकंड के कुछ हिस्से में टखना अपनी टेक-ऑफ़ जगह से {cm:1} cm आगे दिखा। यह चलकर कूदने के फाउल की सीमा से कम है, इसलिए अस्वीकार नहीं किया गया, पर कूदने से पहले कदम रखने की संभावना से इनकार नहीं किया जा सकता: नतीजा पीला है, रिकॉर्डिंग जाँचें",
  }, // NEW-HI

  BJ_SCALE_BODY_DISAGREE: {
    kind: "reason",
    en: "The scale from the A4 sheet and the scale from the athlete's height (measured in the Height test, against their height in the picture while standing still) differ by {pct:0} %, more than the limit. The sheet may not be an A4 sheet, may not stand in the lane, or the phone moved: the result is amber, check the setup",
    hi: "A4 शीट से मिला स्केल और एथलीट की ऊँचाई से मिला स्केल (ऊँचाई टेस्ट में मापी, स्थिर खड़े होने पर तस्वीर में ऊँचाई से) {pct:0} % अलग हैं, सीमा से अधिक। शीट A4 न हो, लेन में न खड़ी हो, या फ़ोन हिला हो सकता है: नतीजा एम्बर है, सेटअप जाँचें",
  }, // NEW-HI

  BJ_SCALE_HEIGHT_MISSING: {
    kind: "reason",
    en: "The scale is set to the athlete's height, but no height measured by the camera in this session, with the athlete standing still in the lane, was found. Another scale was used: the result is amber. Measure the height first, or switch the scale to A4",
    hi: "स्केल एथलीट की ऊँचाई पर है, पर इस सत्र में कैमरे से मापी ऊँचाई, लेन में स्थिर खड़े एथलीट के साथ, नहीं मिली। दूसरा स्केल लगा: नतीजा एम्बर है। पहले ऊँचाई मापें, या स्केल A4 पर बदलें",
  }, // NEW-HI

  BJ_SCALE_HEIGHT_AMBER: {
    kind: "reason",
    en: "The scale comes from the athlete's height, and that Height result was amber: this result is amber too",
    hi: "स्केल एथलीट की ऊँचाई से है, और वह ऊँचाई का नतीजा एम्बर था: यह नतीजा भी एम्बर है",
  }, // NEW-HI

  BJ_GROUND_DISAGREE: {
    kind: "reason",
    en: "The ground line from the athlete's feet and the bottom of the A4 sheet differ by {pct:1} % of the picture height, more than the limit. The sheet may not stand in the lane: the result is amber, check the setup",
    hi: "एथलीट के पैरों से मिली ज़मीन की रेखा और A4 शीट का निचला किनारा तस्वीर की ऊँचाई के {pct:1} % से अलग हैं, सीमा से अधिक। शीट लेन में न खड़ी हो सकती है: नतीजा एम्बर है, सेटअप जाँचें",
  }, // NEW-HI

  BJ_CAMERA_TILTED: {
    kind: "reason",
    en: "The phone was tilted {deg:1} degrees up or down, more than the {maxDeg} degrees allowed for a green result: point it more level",
    hi: "फ़ोन ऊपर या नीचे {deg:1} डिग्री झुका था, हरे नतीजे के लिए अनुमत {maxDeg} डिग्री से अधिक: इसे और सीधा रखें",
  }, // NEW-HI

  BJ_CAMERA_ROLLED: {
    kind: "reason",
    en: "The phone leaned {deg:1} degrees to one side, more than the {maxDeg} degrees allowed for a green result: level it on the stand",
    hi: "फ़ोन एक तरफ़ {deg:1} डिग्री झुका था, हरे नतीजे के लिए अनुमत {maxDeg} डिग्री से अधिक: इसे स्टैंड पर सीधा करें",
  }, // NEW-HI

  BJ_CAMERA_NOT_SQUARE: {
    kind: "reason",
    en: "The camera was turned {deg:1} degrees from square to the lane (read from the take-off tape), more than the {maxDeg} degrees allowed for a green result: turn the stand so the tape points straight away from the camera",
    hi: "कैमरा लेन के समकोण से {deg:1} डिग्री घूमा था (टेक-ऑफ़ टेप से पढ़ा), हरे नतीजे के लिए अनुमत {maxDeg} डिग्री से अधिक: स्टैंड घुमाएँ ताकि टेप कैमरे से सीधा दूर जाए",
  }, // NEW-HI

  BJ_LANDING_SPREAD_UNSURE: {
    kind: "reason",
    en: "After landing and settling, the two ankles read {cm:1} cm apart. That can be a one-foot-ahead landing or the pose model guessing the hidden ankle, so it is not rejected, but a landing on two feet cannot be confirmed: the result is amber, check the recording",
    hi: "उतरने और संभलने के बाद दोनों टखने {cm:1} cm दूर दिखे। यह एक पैर आगे रखकर उतरना या छिपे टखने का पोज़ मॉडल द्वारा अनुमान हो सकता है, इसलिए अस्वीकार नहीं किया गया, पर दोनों पैरों पर उतरने की पुष्टि नहीं हो सकी: नतीजा पीला है, रिकॉर्डिंग जाँचें",
  }, // NEW-HI

  BJ_FEET_NOT_READ: {
    kind: "reject",
    en: "The app could not see the edges of the feet clearly at the start or at the landing, so nothing was measured. Next time: more light, shoes in another colour than the floor, and nobody else near the feet",
    hi: "ऐप शुरू में या उतरते समय पैरों के किनारे साफ़ नहीं देख सका, इसलिए कुछ नापा नहीं गया। अगली बार: ज़्यादा रोशनी, फ़र्श से अलग रंग के जूते, और पैरों के पास कोई और न हो",
  }, // NEW-HI

  BJ_STILL_NOT_READ: {
    kind: "reject",
    en: "The app found no moment with still feet right before the jump and right after the landing, so nothing was measured. Next time: stand still for 2 seconds, jump, then stay where you land without a step until the phone says done",
    hi: "ऐप को कूद से ठीक पहले और उतरने के ठीक बाद पैरों के स्थिर रहने का पल नहीं मिला, इसलिए कुछ नापा नहीं गया। अगली बार: 2 सेकंड स्थिर खड़े रहें, कूदें, फिर जहाँ उतरें वहीं बिना कदम बढ़ाए रुकें जब तक फ़ोन हो गया न कहे",
  }, // NEW-HI

  BJ_SIZE_NOT_READ: {
    kind: "reject",
    en: "The app could not see the athlete from head to feet while standing, and the centimetres come from that. Nothing was measured. Next time: stand straight and side-on, head and both feet in the picture",
    hi: "खड़े रहते समय एथलीट सिर से पैर तक नहीं दिखा, और सेंटीमीटर उसी से मिलते हैं। कुछ नापा नहीं गया। अगली बार: बगल से सीधे खड़े हों, सिर और दोनों पैर तस्वीर में",
  }, // NEW-HI

  BJ_ROOM_NOT_READ: {
    kind: "reject",
    en: "The phone moved during the jump, or the room behind the athlete is too plain to check that it did not. Nothing was measured. Next time: put the phone on a steady stand, do not touch it, and choose a place where the floor or wall shows some detail",
    hi: "कूद के दौरान फ़ोन हिला, या एथलीट के पीछे की जगह इतनी सादी है कि यह जाँचा नहीं जा सका। कुछ नापा नहीं गया। अगली बार: फ़ोन को स्थिर स्टैंड पर रखें, उसे न छुएँ, और ऐसी जगह चुनें जहाँ फ़र्श या दीवार पर कुछ दिखे",
  }, // NEW-HI

  BJ_CLIP_NOT_READ: {
    kind: "reject",
    en: "The recording could not be read, so nothing was measured. Record the jump again",
    hi: "रिकॉर्डिंग पढ़ी नहीं जा सकी, इसलिए कुछ नापा नहीं गया। कूद फिर से रिकॉर्ड करें",
  }, // NEW-HI

  BJ_PHONE_LOW: {
    kind: "reason",
    en: "The phone stood only about {cm:0} cm above the floor. From so low the floor is seen too flat to place the feet exactly. Next time: put the phone about 1 m high",
    hi: "फ़ोन फ़र्श से केवल लगभग {cm:0} सेमी ऊपर था। इतने नीचे से फ़र्श इतना चपटा दिखता है कि पैरों की जगह ठीक से तय नहीं होती। अगली बार: फ़ोन लगभग 1 मीटर ऊँचा रखें",
  }, // NEW-HI

  BJ_PHONE_MOVED: {
    kind: "reason",
    en: "The phone moved between the start and the landing. The app corrected for it, but not surely enough. Next time: use a steady stand and do not touch the phone after pressing the red button",
    hi: "शुरू और उतरने के बीच फ़ोन हिला। ऐप ने इसे ठीक किया, पर पूरे भरोसे से नहीं। अगली बार: स्थिर स्टैंड लगाएँ और लाल बटन दबाने के बाद फ़ोन को न छुएँ",
  }, // NEW-HI

  BJ_LEAN_WRONG: {
    kind: "reason",
    en: "The athlete looks {cm:0} cm taller at the landing than at the start, so the lean of the phone was not read correctly and the distance may be wrong. Next time: level the phone on the stand and do not touch it",
    hi: "उतरने पर एथलीट शुरू से {cm:0} सेमी लंबा दिखता है, इसलिए फ़ोन का झुकाव ठीक नहीं पढ़ा गया और दूरी ग़लत हो सकती है। अगली बार: फ़ोन को स्टैंड पर सीधा करें और उसे न छुएँ",
  }, // NEW-HI

  BJ_PICTURES_DIFFER: {
    kind: "reason",
    en: "Several pictures of the same jump give distances up to {cm:1} cm apart, so the feet were not still or not clearly seen. Check both lines on the picture. Next time: keep the feet still before the jump and after the landing",
    hi: "एक ही कूद की कई तस्वीरें {cm:1} सेमी तक अलग दूरी देती हैं, यानी पैर स्थिर नहीं थे या साफ़ नहीं दिखे। तस्वीर पर दोनों रेखाएँ जाँचें। अगली बार: कूद से पहले और उतरने के बाद पैर स्थिर रखें",
  }, // NEW-HI

  BJ_FELL_BACK: {
    kind: "reason",
    en: "After the landing the seat or a hand was close to the floor. If the athlete fell backward, this attempt does not count: look at the recording. Next time: land on both feet with the arms forward and stay standing",
    hi: "उतरने के बाद शरीर का पिछला हिस्सा या हाथ फ़र्श के पास था। अगर एथलीट पीछे गिरा, तो यह प्रयास नहीं गिना जाता: रिकॉर्डिंग देखें। अगली बार: बाँहें आगे रखकर दोनों पैरों पर उतरें और खड़े रहें",
  }, // NEW-HI

  BJ_LINE1_FAR: {
    kind: "reason",
    en: "Line 1 lies {cm:0} cm from where the body model sees the toes, so it may be on a shadow or on something else. Check line 1 on the picture. Next time: stand still side-on, toes clear of shadows, bags and other shoes",
    hi: "रेखा 1 उस जगह से {cm:0} सेमी दूर है जहाँ बॉडी मॉडल को पंजे दिखते हैं, इसलिए वह छाया या किसी और चीज़ पर हो सकती है। तस्वीर पर रेखा 1 जाँचें। अगली बार: बगल से स्थिर खड़े हों, पंजों के पास छाया, बैग या दूसरे जूते न हों",
  }, // NEW-HI

  BJ_LINE1_NEAR: {
    kind: "reason",
    en: "Line 1 lies {cm:0} cm from where the body model sees the toes. That is allowed, but not close: check line 1 on the picture. Next time: stand still side-on, toes clear of shadows, bags and other shoes",
    hi: "रेखा 1 उस जगह से {cm:0} सेमी दूर है जहाँ बॉडी मॉडल को पंजे दिखते हैं। यह सीमा में है, पर पास नहीं: तस्वीर पर रेखा 1 जाँचें। अगली बार: बगल से स्थिर खड़े हों, पंजों के पास छाया, बैग या दूसरे जूते न हों",
  }, // NEW-HI

  BJ_LINE2_FAR: {
    kind: "reason",
    en: "Line 2 lies {cm:0} cm from where the body model sees the heels, so it may be on a shadow or on something else. Check line 2 on the picture. Next time: land side-on and stay there, heels clear of trousers and shadows",
    hi: "रेखा 2 उस जगह से {cm:0} सेमी दूर है जहाँ बॉडी मॉडल को एड़ियाँ दिखती हैं, इसलिए वह छाया या किसी और चीज़ पर हो सकती है। तस्वीर पर रेखा 2 जाँचें। अगली बार: बगल से उतरें और वहीं रुकें, एड़ियाँ पैंट और छाया से साफ़ दिखें",
  }, // NEW-HI

  BJ_LINE2_NEAR: {
    kind: "reason",
    en: "Line 2 lies {cm:0} cm from where the body model sees the heels. That is allowed, but not close: check line 2 on the picture. Next time: land side-on and stay there, heels clear of trousers and shadows",
    hi: "रेखा 2 उस जगह से {cm:0} सेमी दूर है जहाँ बॉडी मॉडल को एड़ियाँ दिखती हैं। यह सीमा में है, पर पास नहीं: तस्वीर पर रेखा 2 जाँचें। अगली बार: बगल से उतरें और वहीं रुकें, एड़ियाँ पैंट और छाया से साफ़ दिखें",
  }, // NEW-HI

  VJ_HEELS_RAISED: {
    kind: "reject",
    en: "Heels raised at the standing reach: the heels were {cm:1} cm above the toes, over the {maxCm:1} cm allowed. Keep heels down for the standing reach, then jump. This is a recording problem, not an attempt",
    hi: "स्टैंडिंग रीच पर एड़ियाँ उठी थीं: एड़ियाँ पंजों से {cm:1} cm ऊपर थीं, अनुमत {maxCm:1} cm से अधिक। स्टैंडिंग रीच के दौरान एड़ियाँ ज़मीन पर रखें, फिर कूदें। यह रिकॉर्डिंग की समस्या है, प्रयास नहीं गिना जाएगा",
  }, // NEW-HI

  VJ_HEELS_NOT_SEEN: {
    kind: "reason",
    en: "The heels were not seen at line 1, so the app could not check that they stayed down. Next time: keep both feet fully in the picture, in good light",
    hi: "रेखा 1 पर एड़ियाँ दिखाई नहीं दीं, इसलिए ऐप नहीं जाँच सका कि वे ज़मीन पर रहीं। अगली बार: दोनों पैर पूरे तस्वीर में रखें, अच्छी रोशनी में",
  }, // NEW-HI

  VJ_SHAKE_CORRECTED: {
    kind: "reason",
    en: "The phone shook by {px:0} px during the standing reach or the jump. The shake was taken out of the measurement using the picture, so the jump is scored, but the result is amber. Put the phone on a heavy, steady surface",
    hi: "स्टैंडिंग रीच या कूद के दौरान फ़ोन {px:0} px हिला। हिलने को तस्वीर से हटाकर नापा गया, इसलिए कूद गिनी गई, पर नतीजा एम्बर है। फ़ोन को भारी, स्थिर सतह पर रखें",
  },

  VJ_ARM_NOT_VERIFIED: {
    kind: "reason",
    en: "The elbow of the raised arm was not seen at line 1, so the app could not check that the arm was fully stretched. Next time: raise the arm nearer to the phone and keep it clear of the head",
    hi: "रेखा 1 पर उठे हाथ की कोहनी दिखाई नहीं दी, इसलिए ऐप नहीं जाँच सका कि हाथ पूरा तना था। अगली बार: फ़ोन की ओर वाला हाथ उठाएँ और उसे सिर से ढकने न दें",
  }, // NEW-HI

  VJ_NO_DIP_SEEN: {
    kind: "reason",
    en: "No knee bend was seen before the jump. The handbook does not require one, so the jump is scored, but the result is amber because the take-off could not be checked as a jump from the spot",
    hi: "कूदने से पहले घुटने झुकते नहीं दिखे। हैंडबुक में इसकी शर्त नहीं है, इसलिए कूद गिनी गई है, पर नतीजा पीला है क्योंकि जगह से कूदना जाँचा नहीं जा सका",
  }, // NEW-HI

  VJ_STANDING_REACH_UNSURE: {
    kind: "reason",
    en: "The hand was not held still long enough for line 1, so line 1 was read from the steadiest part. Next time: keep the raised hand still through the whole 3, 2, 1 before jumping",
    hi: "रेखा 1 के लिए हाथ काफ़ी देर स्थिर नहीं रहा, इसलिए रेखा 1 सबसे स्थिर हिस्से से पढ़ी गई। अगली बार: कूदने से पहले पूरे 3, 2, 1 तक उठा हाथ स्थिर रखें",
  }, // NEW-HI

  VJ_SIZE_CHANGED_UNSURE: {
    kind: "reason",
    en: "Your size in the picture changed by {pct:1} percent between before and after the jump, so you may have moved a little toward or away from the camera. The jump is scored, but the result is amber",
    hi: "कूदने से पहले और बाद में तस्वीर में आपका आकार {pct:1} प्रतिशत बदला, यानी आप कैमरे की ओर या दूर थोड़ा खिसके हो सकते हैं। कूद गिनी गई है, पर नतीजा पीला है",
  }, // NEW-HI

  BALL_GRAVITY_DIFFERS: {
    kind: "reason",
    en: "The fall of the ball and the athlete's height give sizes that differ by {pct:1} %, so the distance is less sure. Next time: the right height for this athlete, and the phone still on its stand",
    hi: "गेंद का गिरना और एथलीट की ऊँचाई {pct:1} % अलग आकार बताते हैं, इसलिए दूरी कम पक्की है। अगली बार: इसी एथलीट की सही ऊँचाई, और फ़ोन स्टैंड पर स्थिर",
  }, // NEW-HI

  BALL_GRAVITY_NEAR: {
    kind: "reason",
    en: "The fall of the ball and the athlete's height give the same size within {pct:1} %",
    hi: "गेंद का गिरना और एथलीट की ऊँचाई {pct:1} % के भीतर एक ही आकार बताते हैं",
  }, // NEW-HI

  BALL_PATH_UNSURE: {
    kind: "reason",
    en: "The ball was not followed cleanly through the air, so the landing is sure to about {cm} cm only. Next time: a ball in another colour than the background, and more light",
    hi: "हवा में गेंद साफ़ नहीं दिखी, इसलिए गिरने की जगह लगभग {cm} सेमी तक ही पक्की है। अगली बार: पृष्ठभूमि से अलग रंग की गेंद, और ज़्यादा रोशनी",
  }, // NEW-HI

  BALL_TOUCH_FROM_FLOOR: {
    kind: "reason",
    en: "The touch on the ground was not seen, so it was worked out from the path of the ball. Next time: nothing in front of the landing, and a ball in another colour than the ground",
    hi: "गेंद का ज़मीन छूना नहीं दिखा, इसलिए उसे गेंद के रास्ते से निकाला गया। अगली बार: गिरने की जगह के आगे कुछ न हो, और गेंद ज़मीन से अलग रंग की हो",
  }, // NEW-HI

  BALL_GROUND_UNEVEN: {
    kind: "reason",
    en: "The ground at the landing seems {cm} cm higher or lower than at the heels, or the phone leans. Next time: level ground and a level phone",
    hi: "गिरने की जगह की ज़मीन एड़ियों की जगह से {cm} सेमी ऊँची या नीची लगती है, या फ़ोन झुका है। अगली बार: समतल ज़मीन और सीधा फ़ोन",
  }, // NEW-HI

  BALL_HEELS_UNSURE: {
    kind: "reason",
    en: "The heels were not seen clearly before the throw, so line 1 is less sure. Next time: shoes in another colour than the ground, and nothing in front of the feet",
    hi: "थ्रो से पहले एड़ियाँ साफ़ नहीं दिखीं, इसलिए रेखा 1 कम पक्की है। अगली बार: ज़मीन से अलग रंग के जूते, और पैरों के आगे कुछ न हो",
  }, // NEW-HI

  BALL_FACED_THROW: {
    kind: "reason",
    en: "The athlete seems to have faced the throw. Next time: stand with the back to it",
    hi: "एथलीट का मुँह थ्रो की ओर लगता है। अगली बार: थ्रो की ओर पीठ करके खड़े हों",
  }, // NEW-HI

  BALL_RELEASE_NOT_SEEN: {
    kind: "reason",
    en: "The app could not see where the ball left the hands, so only the distance from the heels is given. Next time: the whole body and the raised arms in the picture",
    hi: "ऐप नहीं देख सका कि गेंद हाथों से कहाँ छूटी, इसलिए केवल एड़ियों से दूरी दी गई है। अगली बार: पूरा शरीर और उठी बाँहें तस्वीर में",
  }, // NEW-HI

  BALL_ONE_HAND: {
    kind: "reason",
    en: "The hands were {cm} cm apart when the ball was let go. Next time: throw with both hands on the ball",
    hi: "गेंद छोड़ते समय हाथ {cm} सेमी दूर थे। अगली बार: दोनों हाथों से गेंद फेंकें",
  }, // NEW-HI

  BALL_LOW_RELEASE: {
    kind: "reason",
    en: "The ball was let go below the head. Next time: let go above the head",
    hi: "गेंद सिर से नीचे छोड़ी गई। अगली बार: सिर के ऊपर छोड़ें",
  }, // NEW-HI

  BALL_STEPPED: {
    kind: "reason",
    en: "The heels moved {cm} cm towards the throw before the ball was let go. Next time: keep the feet in place until the ball is gone",
    hi: "गेंद छूटने से पहले एड़ियाँ {cm} सेमी थ्रो की ओर खिसकीं। अगली बार: गेंद छूटने तक पैर अपनी जगह रखें",
  }, // NEW-HI

  METHOD_BALL_FLIGHT: {
    kind: "method",
    en: "Ball throw · {m:2} m from the heels to the first touch · {releaseM:2} m from the point of release · Size from the height, {heightCm:1} cm",
    hi: "गेंद थ्रो · एड़ियों से पहले संपर्क तक {m:2} मीटर · छोड़ने की जगह से {releaseM:2} मीटर · आकार ऊँचाई से, {heightCm:1} सेमी",
  }, // NEW-HI

  METHOD_BALL_HEELS: {
    kind: "method",
    en: "Ball throw · {m:2} m from the heels to the first touch · Size from the height, {heightCm:1} cm",
    hi: "गेंद थ्रो · एड़ियों से पहले संपर्क तक {m:2} मीटर · आकार ऊँचाई से, {heightCm:1} सेमी",
  }, // NEW-HI

  BALL_CLIP_NOT_READ: {
    kind: "reject",
    en: "The recording could not be read, so nothing was measured. Record the throw again",
    hi: "रिकॉर्डिंग पढ़ी नहीं जा सकी, इसलिए कुछ नापा नहीं गया। थ्रो फिर से रिकॉर्ड करें",
  }, // NEW-HI

  BALL_THROW_NOT_SEEN: {
    kind: "reject",
    en: "The app saw no still stand followed by a throw, so nothing was measured. Next time: whole body in the picture, side-on and still until the high beep, then throw",
    hi: "ऐप ने स्थिर खड़े होना और उसके बाद थ्रो नहीं देखा, इसलिए कुछ नापा नहीं गया। अगली बार: पूरा शरीर तस्वीर में, ऊँची बीप तक बगल से और स्थिर, फिर फेंकें",
  }, // NEW-HI

  BALL_STAND_NOT_READ: {
    kind: "reject",
    en: "The athlete could not be read clearly in the still stand, so there is no size and no line 1. Next time: head to feet in the picture, nobody close by, more light",
    hi: "स्थिर खड़े एथलीट साफ़ नहीं पढ़े जा सके, इसलिए न आकार मिला न रेखा 1। अगली बार: सिर से पैर तक तस्वीर में, पास में कोई नहीं, ज़्यादा रोशनी",
  }, // NEW-HI

  BALL_FLIGHT_NOT_READ: {
    kind: "reject",
    en: "The ball was not found in the air, so nothing was measured. Next time: a ball in another colour than the background, the whole flight in the picture, the phone still on its stand",
    hi: "हवा में गेंद नहीं मिली, इसलिए कुछ नापा नहीं गया। अगली बार: पृष्ठभूमि से अलग रंग की गेंद, पूरी उड़ान तस्वीर में, फ़ोन स्टैंड पर स्थिर",
  }, // NEW-HI

  BALL_LEFT_PICTURE: {
    kind: "reject",
    en: "The ball left the picture before it landed. Next time: the phone further away, or the athlete nearer to the edge",
    hi: "गेंद गिरने से पहले तस्वीर से बाहर चली गई। अगली बार: फ़ोन और दूर रखें, या एथलीट किनारे के और पास",
  }, // NEW-HI

  BALL_LANDING_NOT_READ: {
    kind: "reject",
    en: "The ball was seen in the air but not down to the ground. Next time: the landing in the picture, nothing in front of it",
    hi: "गेंद हवा में दिखी पर ज़मीन तक नहीं। अगली बार: गिरने की जगह तस्वीर में हो, उसके आगे कुछ न हो",
  }, // NEW-HI

  METHOD_BJUMP_FLOOR: {
    kind: "method",
    en: "Broad jump · {jumpCm:1} cm on the floor, front of the toes to back of the rear heel · Size from the height, {heightCm:1} cm",
    hi: "लंबी कूद · फ़र्श पर {jumpCm:1} सेमी, पंजों के आगे से पिछली एड़ी के पीछे तक · आकार ऊँचाई से, {heightCm:1} सेमी",
  }, // NEW-HI

  METHOD_BJUMP_LINE: {
    kind: "method",
    en: "AI Broad Jump (take-off line to rear heel) · {jumpCm:1} cm · Two-foot lift +{liftCm:1} cm · Knee {kneeDeg:0}°",
    hi: "AI ब्रॉड जंप (टेक-ऑफ़ रेखा से पीछे की एड़ी) · {jumpCm:1} cm · दोनों पैरों का उठाव +{liftCm:1} cm · घुटना {kneeDeg:0}°",
  }, // NEW-HI

  AUDIT_BJUMP_LINE: {
    kind: "audit",
    en: "Valid two-foot jump: {jumpCm:1} cm (Take-off line to rear heel {lineToHeelCm:1} cm · Lead toe {toeOverLineCm:1} cm over the line, below 0 is behind it · Body travel {travelCm:1} cm · Lift +{liftCm:1} cm · Landing spread {spreadCm:1} cm)",
    hi: "मान्य दो-पैर की कूद: {jumpCm:1} cm (टेक-ऑफ़ रेखा से पीछे की एड़ी {lineToHeelCm:1} cm · आगे का पंजा रेखा से {toeOverLineCm:1} cm आगे, 0 से कम यानी पीछे · शरीर की चाल {travelCm:1} cm · उठाव +{liftCm:1} cm · उतरते समय पैरों का फैलाव {spreadCm:1} cm)",
  }, // NEW-HI

  SITUP_AGE_NEEDED: {
    kind: "reject",
    en: "Age needed: the counting window depends on the athlete's age. Register the athlete's age; under the Concept Note profile the sit-up window is 30 s under 12 and 45 s from 12.",
    hi: "आयु चाहिए: गिनती की अवधि एथलीट की आयु पर निर्भर है। एथलीट की आयु दर्ज करें; कॉन्सेप्ट नोट प्रोफ़ाइल में सिट-अप की अवधि 12 साल से कम के लिए 30 सेकंड और 12 से ऊपर के लिए 45 सेकंड है।",
  }, // NEW-HI

  SITUP_NO_FRAMES: {
    kind: "reject",
    en: "No usable frames after 'go': the athlete was not in view after the 'go' signal, or the recording stopped before it.",
    hi: "'शुरू' के बाद कोई मान्य फ्रेम नहीं: 'शुरू' के संकेत के बाद एथलीट दिखा नहीं, या रिकॉर्डिंग उससे पहले रुक गई।",
  }, // NEW-HI

  SITUP_NEVER_FLAT: {
    kind: "reject",
    en: "Rule 2c: never lay flat on the back (lowest torso {minTorso:0}° > {maxFlat}°). The athlete must lie flat (torso {maxFlat}° or less, hip {minHip}° or more) between sit-ups.",
    hi: "नियम 2c: पीठ के बल सीधा नहीं लेटे (न्यूनतम धड़ {minTorso:0}° > {maxFlat}°)। सिट-अप के बीच एथलीट सीधा लेटे (धड़ {maxFlat}° या कम, कूल्हा {minHip}° या अधिक)।",
    foul: true,
  }, // NEW-HI

  SITUP_NO_CYCLE: {
    kind: "reject",
    en: "No sit-up curl cycle (torso {range:0}° range): complete a full flat ({maxFlat}° or less) → curl up to the knees ({minTop}° or more) → flat cycle.",
    hi: "सिट-अप गति नहीं मिली (धड़ की गति {range:0}°): पूरा चक्र करें: सीधा लेटना ({maxFlat}° या कम) → घुटनों तक उठना ({minTop}° या अधिक) → फिर सीधा लेटना।",
  }, // NEW-HI

  SITUP_ALL_FOULED: {
    kind: "reject",
    en: "0/{reps} valid reps: every rep broke a rule (see the rep list).",
    hi: "0/{reps} मान्य सिट-अप: हर सिट-अप में नियम टूटा (रेप सूची देखें)।",
    foul: true,
  }, // NEW-HI
};
