// Texts: sit and reach.

/** @satisfies {Record<string, import("../reasons.js").Entry>} */
export const SIT_REACH = {
  // ---- Sit and Reach, KHOJ Test 3 (job sitreach). A rule check that cannot be done is amber with a *_UNVERIFIED
  // reason; a clear violation is a rejection that counts as an attempt (foul: true here is the code's own flag; the
  // attempts job decides technical versus athlete foul by code). ----
  SITREACH_FINGERTIPS_NOT_ALIGNED: {
    kind: "reject",
    en: "SAI Rule Foul: the fingertips of the two hands must be aligned, one hand over the other or side by side (the fingertips are {offsetCm:1} cm apart, more than {maxCm:1} cm).",
    hi: "SAI नियम उल्लंघन: दोनों हाथों की उँगलियों के सिरे एक सीध में हों, एक हाथ दूसरे के ऊपर या बराबर में ({offsetCm:1} cm का अंतर, {maxCm:1} cm से अधिक)।",
    foul: true,
  }, // NEW-HI

  SITREACH_PALMS_NOT_DOWN: {
    kind: "reject",
    en: "SAI Rule Foul: the palms must face downwards (the hand is on its edge: tilt {tilt:2}, limit {limit:2}).",
    hi: "SAI नियम उल्लंघन: हथेलियाँ नीचे की ओर हों (हाथ किनारे पर है: झुकाव {tilt:2}, सीमा {limit:2})।",
    foul: true,
  }, // NEW-HI

  SITREACH_TOES_NOT_UP: {
    kind: "reject",
    en: "SAI Rule Foul: the toes must point upwards and the feet stay fixed (the foot is only {deg:0} degrees above the floor, at least {minDeg:0} needed).",
    hi: "SAI नियम उल्लंघन: पंजे ऊपर की ओर रहें और पैर स्थिर रहें (पैर फ़र्श से केवल {deg:0} डिग्री ऊपर है, कम से कम {minDeg:0} चाहिए)।",
    foul: true,
  }, // NEW-HI

  SITREACH_HEELS_TOO_WIDE: {
    kind: "reject",
    en: "SAI Rule Foul: the heels must be about 30 cm apart (they are at least {gapCm:0} cm apart in the picture, over {maxCm:0} cm).",
    hi: "SAI नियम उल्लंघन: एड़ियाँ लगभग 30 cm दूर हों (तस्वीर में कम से कम {gapCm:0} cm दूर हैं, {maxCm:0} cm से अधिक)।",
    foul: true,
  }, // NEW-HI

  SITREACH_BOUNCING: {
    kind: "reject",
    en: "SAI Rule Foul: bouncing is not permitted. Reach forward slowly and hold ({cycles:0} bounces seen, {minCycles:0} or more is a foul).",
    hi: "SAI नियम उल्लंघन: झटके देना मान्य नहीं। धीरे आगे बढ़ें और रुकें ({cycles:0} झटके दिखे, {minCycles:0} या अधिक फाउल है)।",
    foul: true,
  }, // NEW-HI

  SITREACH_JERKY: {
    kind: "reject",
    en: "SAI Rule Foul: no sudden forward movement. The reach moved at {speed:0} cm/s, over the {maxSpeed:0} cm/s allowed.",
    hi: "SAI नियम उल्लंघन: अचानक आगे की गति मान्य नहीं। पहुँच {speed:0} cm/s से बढ़ी, अनुमत {maxSpeed:0} cm/s से अधिक।",
    foul: true,
  }, // NEW-HI

  SITREACH_HANDS_UNVERIFIED: {
    kind: "reason",
    en: "The two hands and their fingertips could not be seen together in enough frames ({seen:pct}% of the hold, {minShare:pct}% needed), so one hand over the other, or side by side, with the fingertips aligned, is not verified and the result is amber",
    hi: "दोनों हाथ और उनकी उँगलियों के सिरे पर्याप्त फ़्रेम में साथ नहीं दिखे (ठहराव का {seen:pct}%, {minShare:pct}% चाहिए), इसलिए हाथ एक के ऊपर एक या बराबर में और उँगलियाँ एक सीध में, यह जाँचा नहीं गया और नतीजा पीला है",
  }, // NEW-HI

  SITREACH_PALMS_UNVERIFIED: {
    kind: "reason",
    en: "Palms facing downwards is not verified (hand tilt {tilt:2} against the {okMax:2} that reads as palm down; a dash means the hand was not seen well enough), so the result is amber",
    hi: "हथेलियाँ नीचे की ओर हैं, यह जाँचा नहीं गया (हाथ का झुकाव {tilt:2}, हथेली नीचे के लिए {okMax:2} चाहिए; – का अर्थ है हाथ ठीक से नहीं दिखा), इसलिए नतीजा पीला है",
  }, // NEW-HI

  SITREACH_TOES_UNVERIFIED: {
    kind: "reason",
    en: "Toes pointing upwards is not verified (the foot stood {deg:0} degrees above the floor, {minDeg:0} needed; a dash means the heel or toe was not seen well enough), so the result is amber",
    hi: "पंजे ऊपर की ओर हैं, यह जाँचा नहीं गया (पैर फ़र्श से {deg:0} डिग्री ऊपर था, {minDeg:0} चाहिए; – का अर्थ है एड़ी या पंजा ठीक से नहीं दिखा), इसलिए नतीजा पीला है",
  }, // NEW-HI

  SITREACH_KNEE_DIP: {
    kind: "reason",
    en: "A knee read bent ({kneeDeg:0}°, under {minDeg:0}°) for {share:pct}% of the frames: not long enough to count as bent knees, so the attempt stands, but the result is amber, check the recording",
    hi: "एक घुटना {share:pct}% फ़्रेम में मुड़ा दिखा ({kneeDeg:0}°, {minDeg:0}° से कम): घुटने मुड़े मानने के लिए यह पर्याप्त देर नहीं था, इसलिए प्रयास मान्य है, पर नतीजा पीला है, रिकॉर्डिंग जाँचें",
  }, // NEW-HI

  SITREACH_KNEE_UNVERIFIED: {
    kind: "reason",
    en: "The other knee could not be seen in enough frames ({seen:pct}% of the hold, {minShare:pct}% needed), so both knees being straight is not verified and the result is amber",
    hi: "दूसरा घुटना पर्याप्त फ़्रेम में नहीं दिखा (ठहराव का {seen:pct}%, {minShare:pct}% चाहिए), इसलिए दोनों घुटने सीधे हैं, यह जाँचा नहीं गया और नतीजा पीला है",
  }, // NEW-HI

  SITREACH_V_HEEL_GAP_UNVERIFIED: {
    kind: "reason",
    en: "The V position and the heel gap of about {targetCm:0} cm cannot be checked from a side view (the gap seen in the picture is {gapCm:0} cm; a dash means the second heel was not seen), so the result is amber unless the assessor confirms the set-up",
    hi: "बगल के दृश्य से V स्थिति और लगभग {targetCm:0} cm की एड़ी की दूरी नहीं जाँची जा सकती (तस्वीर में दूरी {gapCm:0} cm; – का अर्थ है दूसरी एड़ी नहीं दिखी), इसलिए नतीजा पीला है जब तक मूल्यांकनकर्ता सेट-अप की पुष्टि न करे",
  }, // NEW-HI

  SITREACH_HEEL_LINE_UNVERIFIED: {
    kind: "reason",
    en: "The heel and toe could not be seen in enough frames ({seen:pct}% of the hold, {minShare:pct}% needed), so the heel line, where 23 cm is read, is taken from the ankle and the result is amber",
    hi: "एड़ी और पंजा पर्याप्त फ़्रेम में नहीं दिखे (ठहराव का {seen:pct}%, {minShare:pct}% चाहिए), इसलिए एड़ी की रेखा (जहाँ 23 cm पढ़ा जाता है) टखने से ली गई और नतीजा पीला है",
  }, // NEW-HI

  SITREACH_MOTION_UNVERIFIED: {
    kind: "reason",
    en: "The recording ran at {fps:1} frames a second, under the {minFps:0} needed to tell a bounce or a sudden movement, so slow movement is not verified and the result is amber",
    hi: "रिकॉर्डिंग {fps:1} फ़्रेम प्रति सेकंड पर चली, झटके या अचानक गति पहचानने के लिए {minFps:0} चाहिए, इसलिए धीमी गति जाँची नहीं गई और नतीजा पीला है",
  }, // NEW-HI

  SITREACH_ABOVE_TAPE_END: {
    kind: "reason",
    en: "The fingertips read {cm:1} cm, past the 53 cm end of the scale, so {maxCm:0} cm is recorded and the result is amber",
    hi: "उँगलियों का माप {cm:1} cm आया, जो स्केल के 53 cm सिरे से आगे है, इसलिए {maxCm:0} cm दर्ज हुआ और नतीजा पीला है",
  }, // NEW-HI

  SITREACH_BELOW_TAPE_START: {
    kind: "reason",
    en: "The fingertips read {cm:1} cm, below the {minCm:0} cm start of the scale: the scale is not set up as the handbook says, so the reading is kept as it was and the result is amber",
    hi: "उँगलियों का माप {cm:1} cm आया, जो स्केल की {minCm:0} cm शुरुआत से नीचे है: स्केल हैंडबुक के अनुसार नहीं लगा, इसलिए माप जैसा था वैसा रखा गया और नतीजा पीला है",
  }, // NEW-HI

  SITREACH_ZERO_MARK_CHANGED: {
    kind: "reason",
    en: "The tape mark on the heel line was set to {markCm:1} cm, not the handbook's {handbookCm:0} cm, so the reading is amber",
    hi: "एड़ी की रेखा पर टेप का निशान {markCm:1} cm रखा गया, हैंडबुक का {handbookCm:0} cm नहीं, इसलिए माप पीला है",
  }, // NEW-HI

  SITREACH_STAND_NOT_READ: {
    kind: "reject",
    en: "The standing picture could not be read, so there is no size. Stand facing the phone, head to feet in the picture, and record again.",
    hi: "खड़े होने की तस्वीर पढ़ी नहीं जा सकी, इसलिए माप नहीं है। फ़ोन की ओर मुँह करके खड़े हों, सिर से पैर तक तस्वीर में, और फिर रिकॉर्ड करें।",
  }, // NEW-HI

  SITREACH_SIT_NOT_READ: {
    kind: "reject",
    en: "The sitting picture could not be read. Sit facing the phone with straight legs, all of you in the picture, and record again.",
    hi: "बैठने की तस्वीर पढ़ी नहीं जा सकी। फ़ोन की ओर मुँह करके पैर सीधे रखकर बैठें, पूरा शरीर तस्वीर में, और फिर रिकॉर्ड करें।",
  }, // NEW-HI

  SITREACH_HEELS_NOT_READ: {
    kind: "reject",
    en: "The heels could not be seen. Bare feet, hands on the thighs, nothing in front of the feet, then record again.",
    hi: "एड़ियाँ नहीं दिखीं। नंगे पैर, हाथ जाँघों पर, पैरों के आगे कुछ न हो, फिर रिकॉर्ड करें।",
  }, // NEW-HI

  SITREACH_HAND_NOT_READ: {
    kind: "reject",
    en: "The fingertips could not be seen on the floor. Both hands between the feet, fingertips on the floor, then record again.",
    hi: "उँगलियों के सिरे फ़र्श पर नहीं दिखे। दोनों हाथ पैरों के बीच, उँगलियाँ फ़र्श पर, फिर रिकॉर्ड करें।",
  }, // NEW-HI

  SITREACH_PHONE_MOVED: {
    kind: "reject",
    en: "The phone moved between the pictures. Put it firmly on its stand and record again, starting with standing.",
    hi: "तस्वीरों के बीच फ़ोन हिल गया। उसे स्टैंड पर पक्का रखें और खड़े होने से फिर शुरू करें।",
  }, // NEW-HI

  SITREACH_TURNED: {
    kind: "reject",
    en: "The feet were turned away from the phone. Sit straight towards it, both soles facing the phone, and record again.",
    hi: "पैर फ़ोन से घूमे हुए थे। ठीक उसकी ओर बैठें, दोनों तलवे फ़ोन की ओर, और फिर रिकॉर्ड करें।",
  }, // NEW-HI

  SITREACH_PICTURES_DIFFER: {
    kind: "reason",
    en: "The app read the hold several times and the answers were {cm:1} cm apart (up to {maxCm:0} cm is fine), so the score is not certain. Record again and hold still",
    hi: "ऐप ने रुकने को कई बार पढ़ा और उत्तरों में {cm:1} cm का अंतर था ({maxCm:0} cm तक ठीक है), इसलिए अंक पक्का नहीं है। फिर से रिकॉर्ड करें और स्थिर रहें",
  }, // NEW-HI

  SITREACH_HANDS_UNEVEN: {
    kind: "reason",
    en: "One hand was {cm:1} cm ahead of the other, more than {maxCm:0} cm. Keep the fingertips together",
    hi: "एक हाथ दूसरे से {cm:1} cm आगे था, {maxCm:0} cm से अधिक। उँगलियों के सिरे साथ रखें",
  }, // NEW-HI

  SITREACH_HEELS_WIDE: {
    kind: "reason",
    en: "The heels were {gapCm:0} cm apart, the rule is about {targetCm:0} cm",
    hi: "एड़ियाँ {gapCm:0} cm दूर थीं, नियम लगभग {targetCm:0} cm है",
  }, // NEW-HI

  SITREACH_NOT_WATCHED: {
    kind: "reason",
    en: "Nobody confirmed that the knees stay straight and the shoes are off. Tick the box before recording",
    hi: "किसी ने पुष्टि नहीं की कि घुटने सीधे रहे और जूते उतरे थे। रिकॉर्डिंग से पहले बॉक्स पर टिक करें",
  }, // NEW-HI

  AUDIT_SITREACH_WATCHED: {
    kind: "audit",
    en: "Straight knees, bare feet and the V position were watched by the assessor, not read from the pictures",
    hi: "सीधे घुटने, नंगे पैर और V स्थिति मूल्यांकनकर्ता ने देखी, तस्वीरों से नहीं पढ़ी गई",
  }, // NEW-HI

  SITREACH_FEET_MOVED: {
    kind: "reason",
    en: "The heels were read {cm:1} cm away from where they were before the reach (up to {maxCm:0} cm is fine). Keep the feet in one place and record again",
    hi: "एड़ियाँ पहुँचने से पहले की जगह से {cm:1} cm दूर पढ़ी गईं ({maxCm:0} cm तक ठीक है)। पैर एक जगह रखें और फिर से रिकॉर्ड करें",
  }, // NEW-HI

  METHOD_SIT_REACH_PICTURE: {
    kind: "method",
    en: "Read from the pictures, sized by the athlete's height · {score:1} cm (23 cm = heel line)",
    hi: "तस्वीरों से पढ़ा, माप एथलीट की ऊँचाई से · {score:1} cm (23 cm = एड़ी की रेखा)",
  }, // NEW-HI

  AUDIT_SITREACH_PICTURE: {
    kind: "audit",
    en: "{score:1} cm (23 cm = heel line) · fingertips {cm:1} cm from the heel line · heels {gapCm:0} cm apart · held {holdSec:1} s",
    hi: "{score:1} cm (23 cm = एड़ी की रेखा) · उँगलियाँ एड़ी की रेखा से {cm:1} cm · एड़ियाँ {gapCm:0} cm दूर · {holdSec:1} s रुके",
  }, // NEW-HI

  AUDIT_SITREACH_CHECKS: {
    kind: "audit",
    en: "Checks · foot {footDeg:0}° above the floor · heel gap seen {heelGapCm:0} cm · fingertips {fingertipCm:1} cm apart · palm tilt {palmTilt:2} · bounces {bounceCycles:0} · fastest forward {peakSpeed:0} cm/s",
    hi: "जाँच · पैर फ़र्श से {footDeg:0}° ऊपर · एड़ियों की दिखी दूरी {heelGapCm:0} cm · उँगलियों का अंतर {fingertipCm:1} cm · हथेली का झुकाव {palmTilt:2} · झटके {bounceCycles:0} · सबसे तेज़ आगे की गति {peakSpeed:0} cm/s",
  }, // NEW-HI

  AUDIT_SITREACH_SETUP_CONFIRMED: {
    kind: "audit",
    en: "The V position and the heel gap of about 30 cm were confirmed by the assessor, not read from the video",
    hi: "V स्थिति और लगभग 30 cm की एड़ी की दूरी मूल्यांकनकर्ता ने पुष्टि की, वीडियो से नहीं पढ़ी गई",
  }, // NEW-HI

  LINES_NOT_SET_SPRINT: {
    kind: "reject",
    en: "Tap the start line and the finish line on the video before recording. They must be 30 m apart.",
    hi: "रिकॉर्डिंग से पहले वीडियो पर शुरुआती और फ़िनिश रेखा पर टैप करें। दोनों 30 मीटर दूर हों।",
  },

  LINES_NOT_SET_SHUTTLE: {
    kind: "reject",
    en: "Tap the start line and the far line on the video before recording. They must be 10 m apart.",
    hi: "रिकॉर्डिंग से पहले वीडियो पर शुरुआती रेखा और दूर की रेखा पर टैप करें। दोनों 10 मीटर दूर हों।",
  },

  LINES_NOT_SET_BALL: {
    kind: "reject",
    en: "Tap the throw line and the marker on the ground in the video, and choose the marker distance, before recording.",
    hi: "रिकॉर्डिंग से पहले वीडियो में ज़मीन पर थ्रो रेखा और मार्कर पर टैप करें और मार्कर की दूरी चुनें।",
  },

  LINES_NOT_SET_RUN: {
    kind: "reject",
    en: "Tap the line on the video and choose the lap length before recording.",
    hi: "रिकॉर्डिंग से पहले वीडियो पर रेखा पर टैप करें और चक्कर की लंबाई चुनें।",
  },

  RECORDING_TOO_SHORT_SPRINT: {
    kind: "reject",
    en: "Recording too short. Keep recording until the athlete has crossed the finish line.",
    hi: "रिकॉर्डिंग बहुत छोटी। एथलीट के फ़िनिश रेखा पार करने तक रिकॉर्डिंग जारी रखें।",
  },

  RECORDING_TOO_SHORT_SHUTTLE: {
    kind: "reject",
    en: "Recording too short. Keep recording until the athlete has crossed the start line on the fourth run.",
    hi: "रिकॉर्डिंग बहुत छोटी। चौथी दौड़ में एथलीट के शुरुआती रेखा पार करने तक रिकॉर्डिंग जारी रखें।",
  },

  RECORDING_TOO_SHORT_BALL: {
    kind: "reject",
    en: "Recording too short. Keep recording until the ball has landed.",
    hi: "रिकॉर्डिंग बहुत छोटी। गेंद के गिरने तक रिकॉर्डिंग जारी रखें।",
  },

  RECORDING_TOO_SHORT_RUN: {
    kind: "reject",
    en: "Recording too short. Keep recording until the athlete has finished the last lap.",
    hi: "रिकॉर्डिंग बहुत छोटी। अंतिम चक्कर पूरा होने तक रिकॉर्डिंग जारी रखें।",
  },

  PHONE_NOT_STEADY: {
    kind: "reject",
    en: "Phone moved: the phone was not steady before the start. Hold the phone still (or rest it on something steady) and record again.",
    hi: "फ़ोन हिला: शुरू से पहले फ़ोन स्थिर नहीं था। स्थिर पकड़कर (या किसी सहारे पर टिकाकर) फिर रिकॉर्ड करें।",
  }, // NEW-HI

  SCENE_CHANGED: {
    kind: "reject",
    en: "Phone or lighting changed: the scene changed before the throw. Hold the phone still (or rest it on something steady), keep the lane clear and record again.",
    hi: "फ़ोन या रोशनी बदली: थ्रो से पहले दृश्य बदल गया। फ़ोन स्थिर पकड़ें, लेन खाली रखें और फिर रिकॉर्ड करें।",
  },

  NO_START: {
    kind: "reject",
    en: "Start not detected: no movement was seen at the start line. The athlete stands still behind the start line, then runs after recording begins. Keep the start line in view.",
    hi: "शुरुआत नहीं मिली: शुरुआती रेखा पर कोई हरकत नहीं दिखी। एथलीट रेखा के पीछे स्थिर खड़ा हो और रिकॉर्डिंग शुरू होने के बाद दौड़े। शुरुआती रेखा फ्रेम में रखें।",
  }, // NEW-HI

  NO_FINISH: {
    kind: "reject",
    en: "Finish line not crossed: the athlete's torso was not seen reaching the finish line. Keep the finish line in view and record until the athlete is past it.",
    hi: "फ़िनिश रेखा पार नहीं हुई: एथलीट का धड़ फ़िनिश रेखा तक पहुँचता नहीं दिखा। फ़िनिश रेखा फ्रेम में रखें और एथलीट के पार जाने तक रिकॉर्ड करें।",
  },

  SHUTTLE_TURNS: {
    kind: "reject",
    en: "Only {lengths} of 4 lengths seen. The course must be covered four times: out, back, out, then back over the start line. Keep both lines in view and make sure the athlete reaches the far line each time.",
    hi: "4 में से केवल {lengths} चरण दिखे। कोर्स चार बार पूरा होना चाहिए: जाना, लौटना, जाना, फिर शुरुआती रेखा के पार लौटना। दोनों रेखाएँ फ्रेम में रखें और एथलीट हर बार दूर की रेखा तक पहुँचे।",
  },

  TIME_NOT_REALISTIC: {
    kind: "reject",
    en: "Time not realistic: the measured time was {time:2} s. Check that the two lines are {lineM} m apart and that only the athlete moved.",
    hi: "समय यथार्थ नहीं: मापा गया समय {time:2} s था। जाँचें कि दोनों रेखाएँ {lineM} मीटर दूर हैं और केवल एथलीट हिला।",
  }, // NEW-HI

  TIME_NOT_REALISTIC_RUN: {
    kind: "reject",
    en: "Time not realistic: the measured time was {time:mmss}. Check the lap length, that the line is the start and finish line, and that only the athlete moved.",
    hi: "समय यथार्थ नहीं: मापा गया समय {time:mmss} था। चक्कर की लंबाई, कि रेखा शुरुआती और फ़िनिश रेखा है, और केवल एथलीट हिला, यह जाँचें।",
  }, // NEW-HI

  BALL_NOT_SEEN: {
    kind: "reject",
    en: "Ball not seen in flight: the ball was not tracked beyond 1.2 m from the line. Make sure the camera sees the whole flight and landing, the ball stands out from the ground and sky, and nobody else moves in the lane.",
    hi: "उड़ान में गेंद नहीं दिखी: गेंद रेखा से 1.2 मी के आगे ट्रैक नहीं हुई। कैमरे को पूरी उड़ान और गिरने की जगह दिखे, गेंद ज़मीन और आसमान से अलग दिखे, और लेन में कोई और न हिले।",
  },

  BALL_NO_LANDING: {
    kind: "reject",
    en: "Landing not seen: the ball was followed in the air but its first contact with the ground was not seen. Keep the landing area in view and make sure the marker and line are tapped on the ground.",
    hi: "गिरने की जगह नहीं दिखी: गेंद हवा में दिखी पर ज़मीन से पहला संपर्क नहीं दिखा। गिरने की जगह फ्रेम में रखें और रेखा तथा मार्कर ज़मीन पर टैप किए हों।",
  },

  BALL_DISTANCE_NOT_REALISTIC: {
    kind: "reject",
    en: "Distance not realistic: the distance read was {m:2} m. Check the height of this athlete and that the phone stands still, then record the throw again.",
    hi: "दूरी यथार्थ नहीं: पढ़ी गई दूरी {m:2} m थी। इस एथलीट की ऊँचाई जाँचें और यह कि फ़ोन स्थिर खड़ा है, फिर थ्रो दोबारा रिकॉर्ड करें।",
  }, // NEW-HI

  RUN_LAPS_SEEN: {
    kind: "reject",
    en: "{seen} of {laps} laps seen: the athlete was seen crossing the line {seen} time(s) after the start, {laps} are needed for 800 m. Keep the line in view and record until the athlete finishes (the recording stops itself at 17 minutes).",
    hi: "{laps} में से {seen} चक्कर दिखे: एथलीट शुरुआत के बाद रेखा {seen} बार पार करता दिखा, 800 मीटर के लिए {laps} चाहिए। रेखा फ्रेम में रखें और एथलीट के पूरा करने तक रिकॉर्ड करें (17 मिनट पर रिकॉर्डिंग अपने आप रुकती है)।",
  },

  VJ_PHONE_MOVED: {
    kind: "reject",
    en: "The phone moved: the whole picture moved because the phone was tilted or touched during the recording, which looks like a jump. Keep the phone fixed on a stand and do not touch it after pressing Start.",
    hi: "फ़ोन हिला: रिकॉर्डिंग के दौरान फ़ोन झुका या छुआ गया, इसलिए पूरी तस्वीर हिली जो कूद जैसी दिखती है। फ़ोन को स्टैंड पर स्थिर रखें और Start के बाद उसे न छुएँ।",
  }, // NEW-HI

  VJ_MOVED_TOWARD_CAMERA: {
    kind: "reject",
    en: "Moved toward or away from the camera: your size in the picture changed between before and after the movement, so you walked toward or away from the camera rather than jumping on the spot. Stand still in place, then jump straight up.",
    hi: "कैमरे की ओर या दूर गए: हरकत से पहले और बाद में तस्वीर में आपका आकार बदला, यानी आप एक जगह कूदने के बजाय कैमरे की ओर या दूर चले। एक जगह स्थिर खड़े हों, फिर सीधा ऊपर कूदें।",
  },

  VJ_NO_TAKEOFF: {
    kind: "reject",
    en: "No jump take-off seen: a jump starts by bending the knees (the hips go down) just before leaving the ground. That was not seen, so this was not counted as a jump. Bend your knees, then jump straight up.",
    hi: "कूदने की शुरुआत नहीं दिखी: कूद ज़मीन छोड़ने से ठीक पहले घुटने मोड़ने (कूल्हे नीचे जाने) से शुरू होती है। यह नहीं दिखा, इसलिए इसे कूद नहीं माना गया। घुटने मोड़ें, फिर सीधा ऊपर कूदें।",
  },

  VJ_RUNUP: {
    kind: "reject",
    en: "SAI Rule Foul: Standing Vertical Jump must be performed straight up from a stationary two-foot stance (no horizontal run-up or broad jump).",
    hi: "SAI नियम उल्लंघन: एक स्थान पर स्थिर खड़े होकर सीधा ऊपर कूदें (आगे की ओर कूदना अमान्य है)।",
    foul: true,
  },

  VJ_NO_STANDING_REACH: {
    kind: "reject",
    en: "Standing reach not recorded: before jumping, stand side-on to the phone, raise one arm fully and hold it still through 3, 2, 1 with both heels down. That is line 1. Then jump with the hand up.",
    hi: "स्टैंडिंग रीच दर्ज नहीं हुई: कूदने से पहले फ़ोन के बगल से खड़े होकर एक हाथ पूरा ऊपर उठाएँ और दोनों एड़ियाँ ज़मीन पर रखकर 3, 2, 1 तक स्थिर रहें। यही रेखा 1 है। फिर हाथ ऊपर रखकर कूदें।",
  },

  VJ_TIP_NOT_VISIBLE: {
    kind: "reject",
    en: "Fingertip not visible at the top of the jump: keep the reaching hand in view and stretched overhead at the top of the jump so the jump reach can be read.",
    hi: "कूद के शिखर पर उँगली दिखाई नहीं दी: कूद के शिखर पर पहुँचने वाला हाथ फ्रेम में और सिर के ऊपर रखें ताकि जंप रीच पढ़ी जा सके।",
  },

  VJ_REACH_NOT_ABOVE: {
    kind: "reject",
    en: "Jump reach not above standing reach: the fingertip did not rise above the standing reach. Reach up as high as you can at the top of the jump.",
    hi: "जंप रीच स्टैंडिंग रीच से ऊपर नहीं: उँगली स्टैंडिंग रीच से ऊपर नहीं गई। कूद के शिखर पर जितना ऊँचा हो सके पहुँचें।",
  },

  VJ_NO_JUMP: {
    kind: "reject",
    en: "No vertical jump detected: stand still on your spot for 1s, jump straight up with both feet, and land on the same spot.",
    hi: "कोई वर्टिकल जंप नहीं मिली: एक स्थान पर 1 सेकंड स्थिर खड़े रहें, दोनों पैरों से सीधा ऊपर कूदें और उसी स्थान पर उतरें।",
  },

  BJ_NO_HORIZONTAL: {
    kind: "reject",
    en: "No horizontal jump ({cm:1} cm, under 25 cm): stand still on both feet, bend your knees, and jump forward horizontally across the frame.",
    hi: "आगे की ओर कूद नहीं मिली ({cm:1} cm, 25 cm से कम): दोनों पैरों पर स्थिर खड़े हों, घुटने मोड़ें और आगे की ओर कूदें।",
  }, // NEW-HI

  BJ_WALKUP: {
    kind: "reject",
    en: "SAI Rule Foul: Stand stationary behind the take-off line before jumping, no walk-up or run-up permitted ({cm:0} cm walked).",
    hi: "SAI नियम उल्लंघन: कूदने से पहले टेक-ऑफ लाइन के पीछे स्थिर खड़े रहें (चलकर या दौड़कर कूदना अमान्य है) ({cm:0} cm चले)।",
    foul: true,
  }, // NEW-HI

  BJ_TWO_FOOT: {
    kind: "reject",
    en: "SAI Rule Foul: You must take off and land with BOTH feet together (foot separation {sepCm:0} cm, vertical lift {liftCm:1} cm).",
    hi: "SAI नियम उल्लंघन: दोनों पैरों से एक साथ कूदें और दोनों पैरों पर उतरें (पैरों का फैलाव {sepCm:0} cm, उठाव {liftCm:1} cm)।",
    foul: true,
  }, // NEW-HI

  BJ_STEPPED_BACK: {
    kind: "reject",
    en: "SAI Rule Foul: Do not fall or step backward after landing! Hold your two-foot landing steady ({cm:0} cm back).",
    hi: "SAI नियम उल्लंघन: उतरने के बाद पीछे न हटें! दोनों पैरों पर संतुलन बनाए रखें ({cm:0} cm पीछे)।",
    foul: true,
  }, // NEW-HI
};
