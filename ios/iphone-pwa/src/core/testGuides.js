// The on-screen guide of each test: at most five numbered steps in English and Hindi, then "More detail" (owner decision 11 Dec 2026, items 2d and 2e).
// Text only: nothing here measures anything. Every guide says to put the phone on a stand or a fixed surface (never to hold it), the distance and height, what is
// measured and what must be visible. The distances are starting values (about 70 degrees field of view) to be confirmed on the field days: they say "about".
// The first words of each step are what the assessor reads first, so they are the action. Hindi needs a native-speaker check (every string is NEW-HI).

/** The most steps a guide may show before "More detail". */
export const GUIDE_MAX_STEPS = 5;

/** @typedef {{en: string[], hi: string[]}} Steps */
/** @type {Readonly<Record<string, Steps>>} */
export const TEST_GUIDES = Object.freeze({
  height: {
    en: [
      "Put the phone on a stand, a stool or a pile of books, facing the wall, as high as your waist, about 2.5 m away. Do not hold it in your hand. The whole student, from head to heels, must be in the picture.",
      "Stick a plain A4 paper straight on the wall beside the place where the student will stand, with its middle at the height of the student's waist, half way up the body. It must be bright against the wall and clear of the student. The camera finds the paper by itself in a few seconds and a small yellow line appears on it; the app checks it again every few seconds. After this, do not move the phone. With no paper found the result is only AMBER.",
      "The student stands barefoot against the wall, heels, buttocks and upper back touching it, feet together, arms by the sides, looking straight ahead, and stretches tall without lifting the heels.",
      "Head clear (no cap or bun, hair off the ears), nobody else in the picture, no strong light behind the student.",
      "Press Start capture, tick the two declarations, then press the red button and stand still until the reading is taken. A second reading is allowed; the latest one counts.",
    ],
    hi: [
      "फ़ोन को स्टैंड, स्टूल या किताबों के ढेर पर रखें, दीवार की ओर, कमर की ऊँचाई पर, लगभग 2.5 मीटर दूर। फ़ोन को हाथ में न पकड़ें। सिर से एड़ी तक पूरा विद्यार्थी स्क्रीन में दिखना चाहिए।",
      "दीवार पर, जहाँ विद्यार्थी खड़ा होगा उसके बगल में, उसका बीच विद्यार्थी की कमर की ऊँचाई पर, यानी आधे शरीर पर, एक सादा A4 काग़ज़ सीधा चिपकाएँ। वह दीवार से साफ़ अलग दिखे और विद्यार्थी से दूर रहे। कैमरा काग़ज़ को कुछ सेकंड में अपने आप ढूँढ लेता है और उस पर छोटी पीली रेखा दिखती है; ऐप उसे हर कुछ सेकंड में फिर जाँचता है। इसके बाद फ़ोन न हिलाएँ। काग़ज़ न मिले तो नतीजा सिर्फ़ AMBER रहता है।",
      "विद्यार्थी नंगे पैर दीवार से सटकर खड़ा हो: एड़ियाँ, कूल्हे और ऊपरी पीठ दीवार को छुएँ, पैर जुड़े, हाथ बगल में, सामने देखे, और एड़ियाँ उठाए बिना ऊपर तनकर खड़ा हो।",
      "सिर खुला हो (टोपी या जूड़ा नहीं, बाल कानों से हटे), तस्वीर में कोई और न हो, पीछे तेज़ रोशनी न हो।",
      "Start capture दबाएँ, दोनों घोषणाओं पर टिक करें, फिर लाल बटन दबाएँ और रीडिंग लिए जाने तक स्थिर खड़े रहें। दूसरी रीडिंग की अनुमति है; आख़िरी गिनी जाती है।",
    ],
  },
  weight: {
    en: [
      "Put the scale on a flat, hard floor. The athlete stands barefoot in the middle of the scale, still, looking ahead.",
      "Read the number on the display and type it, rounded to the nearest kg.",
      "If a photo of the display is taken (optional), the whole display must be in the picture and sharp: digits readable, no glare, no one else in it.",
      "Check the typed number against the display before saving. The latest weight counts.",
    ],
    hi: [
      "तराज़ू को समतल, कठोर फ़र्श पर रखें। एथलीट नंगे पैर तराज़ू के बीच में स्थिर खड़ा हो, सामने देखते हुए।",
      "डिस्प्ले का अंक पढ़ें और निकटतम किलो में पूरा करके लिखें।",
      "डिस्प्ले की फ़ोटो (वैकल्पिक) लें तो पूरा डिस्प्ले तस्वीर में हो और साफ़ हो: अंक पढ़े जा सकें, चमक न हो, कोई और न दिखे।",
      "सहेजने से पहले लिखा अंक डिस्प्ले से मिला लें। आख़िरी वज़न गिना जाता है।",
    ],
  },
  sit_and_reach: {
    en: [
      "Put the phone on a stand or a fixed surface, side-on to the legs, about 2 to 2.5 m away and low (about the seated hip height), so both hands, the feet, the knees and the floor tape are in the picture.",
      "Tape the floor tape (0 to 53 cm) flat between the legs with the 23 cm mark exactly on the heel line. Mark the two heel places on the floor 15 cm to each side of the tape (30 cm apart).",
      "The athlete sits with the legs straight in a V, heels on the marks, toes pointing up, shoes off, feet against the box. Tick the set-up box only after checking these.",
      "Palms down, hands together, reach forward slowly with no bounce and no lunge, and hold the farthest point still for 2 seconds.",
      "Press Start capture, then the red button. Three attempts; the best counts. A bent knee, a bounce or one hand ahead of the other is not accepted.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर रखें, पैरों के बगल से, लगभग 2 से 2.5 मीटर दूर और नीचे (बैठे हुए कूल्हे की ऊँचाई के आसपास), ताकि दोनों हाथ, पैर, घुटने और फ़र्श का टेप तस्वीर में रहें।",
      "फ़र्श का टेप (0 से 53 cm) दोनों पैरों के बीच समतल चिपकाएँ, 23 cm का निशान ठीक एड़ी की रेखा पर। फ़र्श पर दोनों एड़ियों की जगह टेप के दोनों ओर 15 cm पर (आपस में 30 cm) निशान लगाएँ।",
      "एथलीट पैर सीधे V में फैलाकर बैठे, एड़ियाँ निशानों पर, पंजे ऊपर की ओर, जूते उतरे, पैर बॉक्स से सटे। ये जाँचने के बाद ही सेट-अप का बॉक्स चुनें।",
      "हथेलियाँ नीचे, हाथ साथ, धीरे-धीरे आगे पहुँचें, उछाल या झटका नहीं, और सबसे दूर के बिंदु पर 2 सेकंड स्थिर रुकें।",
      "Start capture दबाएँ, फिर लाल बटन। तीन प्रयास; सबसे अच्छा गिना जाता है। मुड़ा घुटना, उछाल या एक हाथ दूसरे से आगे स्वीकार नहीं।",
    ],
  },
  vertical_jump: {
    en: [
      "Put the phone on a stand, a stool or a pile of books, facing the wall, as high as your waist. Do not hold it in your hand. The whole student and the space above their head must be in the picture.",
      "Stick a plain A4 paper straight on the wall beside the place where the student will jump, bright against the wall and clear of the student. The camera finds it by itself in a few seconds and a small yellow line appears on it. After this, do not move the phone.",
      "Point 1, the standing reach: the student stands beside the wall, both heels flat, raises the jumping hand straight up and keeps it still until the 1.5 second timer ends. If the hand comes down, the timer starts again.",
      "Point 2, the jump reach: within 5 seconds the student jumps straight up from the same spot, no step, no run, keeping the hand up, and reaches as high as possible. The score is point 2 minus point 1.",
      "Three tries; the best one counts. If the heels came off the floor at point 1, or the student stepped before jumping, do that try again.",
    ],
    hi: [
      "फ़ोन को स्टैंड, स्टूल या किताबों के ढेर पर रखें, दीवार की ओर, कमर की ऊँचाई पर। फ़ोन को हाथ में न पकड़ें। पूरा विद्यार्थी और उसके सिर के ऊपर की जगह स्क्रीन में दिखे।",
      "दीवार पर, जहाँ विद्यार्थी कूदेगा उसके बगल में, एक सादा A4 काग़ज़ सीधा चिपकाएँ, दीवार से साफ़ अलग दिखे और विद्यार्थी से दूर रहे। कैमरा उसे कुछ सेकंड में अपने आप ढूँढ लेता है और उस पर पीली रेखा दिखती है। इसके बाद फ़ोन न हिलाएँ।",
      "बिंदु 1, खड़े होकर पहुँच: विद्यार्थी दीवार के बगल में खड़ा हो, दोनों एड़ियाँ ज़मीन पर, कूदने वाला हाथ सीधा ऊपर उठाए और 1.5 सेकंड का टाइमर खत्म होने तक स्थिर रखे। हाथ नीचे आया तो टाइमर फिर शुरू होगा।",
      "बिंदु 2, कूद की पहुँच: 5 सेकंड के भीतर विद्यार्थी उसी जगह से सीधा ऊपर कूदे, कोई कदम नहीं, दौड़ नहीं, हाथ ऊपर रखे और जितना ऊँचा हो सके पहुँचे। स्कोर = बिंदु 2 घटा बिंदु 1।",
      "तीन प्रयास; सबसे अच्छा गिना जाता है। अगर बिंदु 1 पर एड़ियाँ उठ गईं, या कूदने से पहले कदम चला, तो वह प्रयास दोबारा करें।",
    ],
  },
  broad_jump: {
    en: [
      "Put the phone on a stand or a fixed surface, side-on to the jump, 3 to 4 m from the lane (about 3.5 m is best), at knee to waist height, in landscape, square to the lane (looking straight across it). The take-off line, the whole jump and the landing must be in the picture. The phone stays on the stand, never in the hand.",
      "Mark the take-off line on the floor with a strip of tape across the lane. Then stand a plain A4 paper on the floor in the lane, beside the take-off line, with its long side pointing up and its bottom edge touching the floor, facing the camera, exactly in line with where the feet will be (tape it to a book or a box). Nearer or farther than the feet by 10 cm shifts the result by about 7 cm. The camera finds the paper by itself in a few seconds and a small yellow line appears on it. The scale comes only from this paper; no length is typed.",
      "In the app tap Set take-off line exactly on the tape. Do not touch the stand or the paper afterwards. If the yellow line disappears or turns dashed, the paper or the phone moved: put it back before the jump.",
      "The athlete stands behind the line, feet slightly apart, no toe over the line, and takes off with both feet together, swinging the arms and bending the knees. No step, no run-up. Land on both feet without falling backward, with the heels visible at landing and the whole landing area in the picture.",
      "Press Start capture, then the red button, for each jump. Three attempts; the longest counts, measured from the line to the back of the heels. If the result is amber, tap the attempt in the list to see why.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर रखें, कूद के बगल से, लेन से 3 से 4 मीटर दूर (लगभग 3.5 मीटर सबसे अच्छा), घुटने से कमर की ऊँचाई पर, लैंडस्केप में, लेन के समकोण पर (उसे सीधे आर-पार देखते हुए)। टेक-ऑफ़ रेखा, पूरी कूद और उतरने की जगह तस्वीर में हो। फ़ोन स्टैंड पर रहे, हाथ में कभी नहीं।",
      "ज़मीन पर लेन के आर-पार टेप की पट्टी से टेक-ऑफ़ रेखा बनाएँ। फिर एक सादा A4 काग़ज़ लेन में, टेक-ऑफ़ रेखा के बगल में, उसकी लंबी भुजा ऊपर की ओर और निचला किनारा ज़मीन को छूता हुआ, कैमरे की ओर मुँह करके, ठीक वहीं खड़ा करें जहाँ पैर रहेंगे (किताब या डिब्बे पर टेप से लगाएँ)। पैरों से 10 सेमी आगे-पीछे होने पर नतीजा लगभग 7 सेमी बदल जाता है। कैमरा काग़ज़ को कुछ सेकंड में अपने आप ढूँढ लेता है और उस पर छोटी पीली रेखा दिखती है। स्केल सिर्फ़ इसी काग़ज़ से मिलता है; कोई लंबाई टाइप नहीं होती।",
      "ऐप में टेक-ऑफ़ रेखा तय करें दबाकर ठीक टेप पर टैप करें। बाद में स्टैंड या काग़ज़ को न छुएँ। पीली रेखा ग़ायब हो या टूटी दिखे तो काग़ज़ या फ़ोन हिला है: कूद से पहले उसे वापस रखें।",
      "एथलीट रेखा के पीछे, पैर थोड़े खुले रखकर खड़ा हो, कोई पंजा रेखा के ऊपर न हो, और बाँहें झुलाते व घुटने मोड़ते हुए दोनों पैरों को साथ रखकर कूदे। कोई कदम या दौड़ नहीं। पीछे गिरे बिना दोनों पैरों पर उतरे; उतरते समय एड़ियाँ दिखें और उतरने की पूरी जगह तस्वीर में हो।",
      "हर कूद के लिए Start capture दबाएँ, फिर लाल बटन। तीन प्रयास; सबसे लंबा गिना जाता है, रेखा से एड़ियों के पिछले हिस्से तक। नतीजा एम्बर हो तो सूची में प्रयास पर टैप करके कारण देखें।",
    ],
  },
  medicine_ball_throw: {
    en: [
      "Put the phone on a stand or a fixed surface at the side of the lane, in landscape, far enough back (about 12 to 15 m) to see the throw line, the whole flight and the landing.",
      "Lay a tape along the lane with a marker at a known distance. In the app tap Set throw line on the line and Set marker on the marker, and choose its distance.",
      "Ball: 2 kg for males, 1 kg for females. The athlete stands with the heels at the line and the back to the throw.",
      "Hold the ball in both hands with straight arms, raise it to chest height, swing it down between the legs bending the knees, then bring it back over the head and release it above the head leaning backward. Falling backward over the line afterwards is allowed.",
      "Press Start capture, then the red button. Three attempts. Nobody else moves in the lane, and the ball must stand out from the ground and the sky.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर लेन के किनारे रखें, लैंडस्केप में, इतना पीछे (लगभग 12 से 15 मीटर) कि थ्रो रेखा, पूरी उड़ान और गिरने की जगह दिखे।",
      "लेन के साथ टेप बिछाएँ और एक ज्ञात दूरी पर मार्कर रखें। ऐप में रेखा पर थ्रो रेखा तय करें और मार्कर पर मार्कर तय करें दबाएँ, फिर उसकी दूरी चुनें।",
      "गेंद: पुरुषों के लिए 2 kg, महिलाओं के लिए 1 kg। एथलीट एड़ियाँ रेखा पर रखकर, थ्रो की ओर पीठ करके खड़ा हो।",
      "गेंद दोनों हाथों में सीधी बाँहों से पकड़ें, छाती तक उठाएँ, घुटने मोड़ते हुए टाँगों के बीच नीचे झुलाएँ, फिर सिर के ऊपर से पीछे ले जाकर पीछे झुकते हुए सिर के ऊपर से छोड़ें। छोड़ने के बाद रेखा के पार पीछे गिरना मान्य है।",
      "Start capture दबाएँ, फिर लाल बटन। तीन प्रयास। लेन में कोई और न हिले, और गेंद ज़मीन व आसमान से अलग दिखे।",
    ],
  },
  sprint_30m: {
    en: [
      "Put the phone on a stand or a fixed surface at the side of the track, in landscape, about 22 to 25 m back and level with the middle of the track, so both lines are in the picture.",
      "Mark the start and finish lines 30 m apart. In the app tap Set start line and Set finish line on the lines.",
      "One athlete at a time stands still behind the start line.",
      "Press Start capture, then the red button, then say ready, go. The athlete runs through the finish line.",
      "Two trials; the best counts. Keep recording until the athlete is past the finish line, then press the round Stop button.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर ट्रैक के किनारे रखें, लैंडस्केप में, लगभग 22 से 25 मीटर पीछे और ट्रैक के बीच के सामने, ताकि दोनों रेखाएँ तस्वीर में हों।",
      "शुरुआती और फ़िनिश रेखाएँ 30 मीटर दूर बनाएँ। ऐप में रेखाओं पर शुरुआती रेखा तय करें और फ़िनिश रेखा तय करें दबाएँ।",
      "एक समय में एक एथलीट शुरुआती रेखा के पीछे स्थिर खड़ा हो।",
      "Start capture दबाएँ, फिर लाल बटन, फिर बोलें तैयार, शुरू। एथलीट फ़िनिश रेखा के पार दौड़े।",
      "दो प्रयास; सबसे अच्छा गिना जाता है। एथलीट के फ़िनिश रेखा पार करने तक रिकॉर्डिंग चलने दें, फिर गोल Stop बटन दबाएँ।",
    ],
  },
  shuttle_run: {
    en: [
      "Put the phone on a stand or a fixed surface, in landscape, about 8 to 10 m back and level with the middle of the course, so both lines, 10 m apart, are in the picture.",
      "In the app tap Set start line and Set far line on the lines.",
      "One athlete at a time stands behind the start line.",
      "Run to the far line, touch it with one hand, return and touch the start line, and repeat. On the fourth run cross the start line (40 m in all).",
      "Press Start capture, then the red button. One attempt. The result is always amber because a hand touching the line cannot be seen.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर रखें, लैंडस्केप में, लगभग 8 से 10 मीटर पीछे और कोर्स के बीच के सामने, ताकि 10 मीटर दूर दोनों रेखाएँ तस्वीर में हों।",
      "ऐप में रेखाओं पर शुरुआती रेखा तय करें और दूर की रेखा तय करें दबाएँ।",
      "एक समय में एक एथलीट शुरुआती रेखा के पीछे खड़ा हो।",
      "दूर की रेखा तक दौड़ें, एक हाथ से छुएँ, लौटकर शुरुआती रेखा छुएँ, और दोहराएँ। चौथी दौड़ में शुरुआती रेखा पार करें (कुल 40 मीटर)।",
      "Start capture दबाएँ, फिर लाल बटन। एक प्रयास। नतीजा हमेशा पीला रहता है क्योंकि रेखा पर हाथ का स्पर्श दिखाई नहीं देता।",
    ],
  },
  sit_ups: {
    en: [
      "Put the phone on a stand or a fixed surface, side-on, about 2 to 2.5 m away and 30 to 50 cm above the floor, so the whole body, the mat and the partner's hands are in the picture.",
      "Measure the height by camera first, in the same session; without it the heel check is amber.",
      "The athlete lies on the back, knees bent under 90 degrees, heels within 30 cm of the buttocks, fingers clasped behind the neck, elbows on the floor, the partner holding the feet.",
      "Press Start capture, then the red button. After ready and go, curl up until the elbows touch the knees and come back with the elbows flat before the next one. 45 seconds.",
      "One attempt. A sit-up does not count if the fingers come apart, an elbow pushes off the floor or the elbows do not return flat.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर रखें, बगल से, लगभग 2 से 2.5 मीटर दूर और फ़र्श से 30 से 50 cm ऊपर, ताकि पूरा शरीर, मैट और साथी के हाथ तस्वीर में हों।",
      "पहले उसी सत्र में कैमरे से ऊँचाई नापें; इसके बिना एड़ी की जाँच पीली रहती है।",
      "एथलीट पीठ के बल लेटे, घुटने 90 डिग्री से कम मुड़े, एड़ियाँ कूल्हों से 30 cm के भीतर, उँगलियाँ सिर के पीछे गुँथी, कोहनियाँ फ़र्श पर, साथी पैर पकड़े।",
      "Start capture दबाएँ, फिर लाल बटन। तैयार और शुरू के बाद, कोहनियाँ घुटनों को छूने तक उठें और अगले से पहले कोहनियाँ समतल लौटाएँ। 45 सेकंड।",
      "एक प्रयास। उँगलियाँ खुलें, कोहनी फ़र्श से धक्का दे, या कोहनियाँ समतल न लौटें तो सिट-अप नहीं गिना जाता।",
    ],
  },
  endurance_run: {
    en: [
      "Put the phone on a stand or a fixed surface 5 to 10 m from the start and finish line, in landscape, with the line in view and the battery fully charged.",
      "Tap Set start / finish line on the line and choose 400 m laps (2 laps) or 200 m laps (4 laps).",
      "One athlete at a time stands still behind the line.",
      "Press Start capture, then the red button, then give the start signal. The recording stops by itself after the finish, or 17 minutes after it starts.",
      "One attempt.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर शुरुआती/फ़िनिश रेखा से 5 से 10 मीटर दूर रखें, लैंडस्केप में, रेखा दिखे और बैटरी पूरी चार्ज हो।",
      "रेखा पर शुरुआती / फ़िनिश रेखा तय करें दबाएँ और 400 मीटर के चक्कर (2 चक्कर) या 200 मीटर के चक्कर (4 चक्कर) चुनें।",
      "एक समय में एक एथलीट रेखा के पीछे स्थिर खड़ा हो।",
      "Start capture दबाएँ, फिर लाल बटन, फिर शुरू का संकेत दें। रिकॉर्डिंग फ़िनिश के बाद अपने आप रुकती है, या शुरू होने के 17 मिनट बाद।",
      "एक प्रयास।",
    ],
  },
});

/**
 * The steps of a test's guide.
 * @param {string} testKey @param {"en"|"hi"} lang
 * @returns {string[]} empty when the test has no structured guide
 */
export function guideSteps(testKey, lang) {
  const g = TEST_GUIDES[testKey];
  return g ? g[lang === "hi" ? "hi" : "en"] : [];
}
