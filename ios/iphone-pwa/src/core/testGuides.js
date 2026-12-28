// The on-screen guide of each test: at most five numbered steps in English and Hindi, then "More detail" (owner decision 11 Dec 2026, items 2d and 2e).
// Text only: nothing here measures anything. Every guide says to put the phone on a stand or a fixed surface (never to hold it), the distance and height, what is
// measured and what must be visible. The distances are starting values (about 70 degrees field of view) to be confirmed on the field days: they say "about".
// The first words of each step are what the assessor reads first, so they are the action. Hindi needs a native-speaker check (every string is NEW-HI).

import { HEIGHT_STEPS } from "../tests/height/heightText.js";

/** The most steps a guide may show before "More detail". */
export const GUIDE_MAX_STEPS = 5;

/** @typedef {{en: string[], hi: string[]}} Steps */
/** @type {Readonly<Record<string, Steps>>} */
export const TEST_GUIDES = Object.freeze({
  height: {      // 23 Dec 2026 (owner): the Height page's own steps (src/tests/height/heightText.js), each as one sentence; the tips row is not a step
    en: HEIGHT_STEPS.en.slice(0, 4).map(([t, d]) => `${t}. ${d.replace("{sec}", "3")}`),
    hi: HEIGHT_STEPS.hi.slice(0, 4).map(([t, d]) => `${t}। ${d.replace("{sec}", "3")}`),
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
      "Put the phone on a stand or a fixed surface in front of the feet, about 1 m high and 2.5 m away. Standing, the athlete is in the picture from head to feet. Do the Height test first: the height gives the size, so no tape is needed.",
      "Bare feet, and trousers that do not cover them. The athlete stands facing the phone, then sits on the same spot with the hands on the thighs: feet towards the phone, legs straight in a V, heels about 30 cm apart, toes up.",
      "Palms down, hands together, reach forward slowly along the floor between the feet, and hold the farthest point still for 2 seconds.",
      "Press Start, then the red button, and follow the words on the screen: stand, sit, reach. Watch that the knees stay straight: the phone cannot see that from the front.",
      "Three attempts; the best counts. For the next attempt the athlete stays seated. Do not move the phone.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर रखें, पैरों के सामने, लगभग 1 मीटर ऊँचा और 2.5 मीटर दूर। खड़े होने पर एथलीट सिर से पैर तक तस्वीर में हो। पहले ऊँचाई टेस्ट करें: माप ऊँचाई से मिलता है, इसलिए टेप की ज़रूरत नहीं।",
      "नंगे पैर, और पैंट पैरों को न ढके। एथलीट फ़ोन की ओर मुँह करके खड़ा हो, फिर उसी जगह हाथ जाँघों पर रखकर बैठे: पैर फ़ोन की ओर, सीधे V में, एड़ियाँ लगभग 30 cm दूर, पंजे ऊपर।",
      "हथेलियाँ नीचे, हाथ साथ, पैरों के बीच फ़र्श पर धीरे आगे पहुँचें, और सबसे दूर के बिंदु पर 2 सेकंड स्थिर रुकें।",
      "Start दबाएँ, फिर लाल बटन, और स्क्रीन के शब्दों के अनुसार करें: खड़े हों, बैठें, पहुँचें। देखते रहें कि घुटने सीधे रहें: सामने से फ़ोन यह नहीं देख सकता।",
      "तीन प्रयास; सबसे अच्छा गिना जाता है। अगले प्रयास के लिए एथलीट बैठा रहे। फ़ोन न हिलाएँ।",
    ],
  },
  vertical_jump: {
    en: [
      "Put the phone upright on a stand or a fixed surface, about 1 m high and 3 m from the student. Do not hold it in your hand. Head to feet and the space above the raised hand must be in the picture.",
      "The student stands straight on the jumping spot, side-on to the phone, arms down, still for a second. The size comes from the measured height, so do the Height test first. No sheet, wall or tape is needed.",
      "Line 1, the standing reach: on the same spot, both heels flat, one arm straight up, still while the app counts 3, 2, 1. If the hand comes down, the count starts again.",
      "Line 2, the jump reach: within 5 seconds the student jumps straight up from the same spot, no step, no run, keeping the hand up, and reaches as high as possible. The score is line 2 minus line 1.",
      "Three tries; the best one counts. If the heels came off the floor at line 1, or the student stepped before jumping, do that try again.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर सीधा रखें, लगभग 1 मीटर ऊँचा और विद्यार्थी से 3 मीटर दूर। फ़ोन को हाथ में न पकड़ें। सिर से पैर और उठे हाथ के ऊपर की जगह स्क्रीन में दिखे।",
      "विद्यार्थी कूदने की जगह पर सीधा खड़ा हो, फ़ोन के बगल से, हाथ नीचे, एक सेकंड स्थिर। आकार नापी हुई ऊँचाई से मिलता है, इसलिए पहले ऊँचाई टेस्ट करें। शीट, दीवार या टेप की ज़रूरत नहीं।",
      "रेखा 1, खड़े होकर पहुँच: उसी जगह, दोनों एड़ियाँ ज़मीन पर, एक हाथ सीधा ऊपर, ऐप के 3, 2, 1 गिनने तक स्थिर। हाथ नीचे आया तो गिनती फिर शुरू होगी।",
      "रेखा 2, कूद की पहुँच: 5 सेकंड के भीतर विद्यार्थी उसी जगह से सीधा ऊपर कूदे, कोई कदम नहीं, दौड़ नहीं, हाथ ऊपर रखे और जितना ऊँचा हो सके पहुँचे। स्कोर = रेखा 2 घटा रेखा 1।",
      "तीन प्रयास; सबसे अच्छा गिना जाता है। अगर रेखा 1 पर एड़ियाँ उठ गईं, या कूदने से पहले कदम चला, तो वह प्रयास दोबारा करें।",
    ],
  },
  broad_jump: {
    en: [
      "Put the phone on a stand or a fixed surface, sideways (landscape), about 1 m high and 4 m from the lane, looking straight across it. Never in the hand. The start and the landing must both be in the picture.",
      "No tape line and no A4 sheet: the app draws both lines on the floor. The size comes from the athlete's height, so do the Height test first. Good light, and shoes in another colour than the floor.",
      "The athlete stands side-on, the feet side by side and slightly apart, near one side of the picture, and holds still for 2 seconds. Line 1 is drawn at the front of the toes.",
      "The athlete jumps with both feet, lands on both feet with the heels visible, and stays there without a step. Line 2 is drawn at the back of the heels.",
      "Press Start, then the red button. 3 attempts; the longest counts, from the front of the toes to the back of the rear heel.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर रखें, आड़ा (लैंडस्केप), लगभग 1 मीटर ऊँचा और लेन से 4 मीटर दूर, सीधे लेन के आर-पार देखता हुआ। हाथ में कभी नहीं। शुरू और उतरने की जगह दोनों तस्वीर में हों।",
      "टेप की रेखा और A4 शीट नहीं चाहिए: ऐप दोनों रेखाएँ फ़र्श पर खुद बनाता है। आकार एथलीट की ऊँचाई से मिलता है, इसलिए पहले ऊँचाई टेस्ट करें। अच्छी रोशनी, और फ़र्श से अलग रंग के जूते।",
      "एथलीट तस्वीर के एक किनारे के पास बगल से, दोनों पैर बराबर और थोड़े खुले रखकर खड़ा हो और 2 सेकंड स्थिर रहे। रेखा 1 पंजों के आगे बनती है।",
      "एथलीट दोनों पैरों से कूदे, दोनों पैरों पर उतरे, एड़ियाँ दिखें, और बिना कदम बढ़ाए वहीं रुके। रेखा 2 एड़ियों के पीछे बनती है।",
      "Start दबाएँ, फिर लाल बटन। 3 प्रयास; सबसे लंबा गिना जाता है, पंजों के आगे से पिछली एड़ी के पीछे तक।",
    ],
  },
  medicine_ball_throw: {
    en: [
      "Put the phone sideways on a stand or a fixed surface, about 1 m high and level, about 10 m to the side of the lane. For throws over 10 m stand it as far away as the throw is long. The athlete near one edge of the picture, the free side behind their back, the landing in the picture.",
      "No tape, no marker, nothing to tap: the app finds the heels, the ball in the air and the landing itself. The size comes from the athlete's height, so do the Height test first.",
      "Ball: 2 kg for males, 1 kg for females, in another colour than the ground and the sky. Press Start, then the red button. The athlete stands side-on to the phone, heels side by side, back to the throw, still, the ball held low. Every second beeps.",
      "At the high beep: raise the ball to chest height with straight arms, swing it down between the legs, then without a pause back over the head and let go above the head. Falling backward afterwards is allowed.",
      "Nobody touches the ball and nobody else moves in the lane until the app says done. Two distances come out: from the heels, which is the score, and from the point of release. Three attempts.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर आड़ा रखें, लगभग 1 मीटर ऊँचा और सीधा, लेन के बगल में लगभग 10 मीटर दूर। 10 मीटर से लंबे थ्रो के लिए उतनी ही दूर रखें जितना लंबा थ्रो है। एथलीट तस्वीर के एक किनारे के पास, पीठ के पीछे खाली जगह, गिरने की जगह तस्वीर में।",
      "न टेप, न मार्कर, न कुछ दबाना: ऐप एड़ियाँ, हवा में गेंद और गिरने की जगह खुद ढूँढता है। आकार एथलीट की ऊँचाई से आता है, इसलिए पहले ऊँचाई टेस्ट करें।",
      "गेंद: पुरुषों के लिए 2 kg, महिलाओं के लिए 1 kg, ज़मीन और आसमान से अलग रंग की। Start दबाएँ, फिर लाल बटन। एथलीट फ़ोन की ओर बगल से, एड़ियाँ बराबर, पीठ थ्रो की ओर, स्थिर, गेंद नीचे पकड़े खड़ा हो। हर सेकंड बीप बजती है।",
      "ऊँची बीप पर: सीधी बाँहों से गेंद छाती तक उठाएँ, टाँगों के बीच नीचे झुलाएँ, फिर बिना रुके सिर के ऊपर से पीछे ले जाकर सिर के ऊपर छोड़ें। बाद में पीछे गिरना मान्य है।",
      "जब तक ऐप पूरा न कहे, कोई गेंद न छुए और लेन में कोई और न हिले। दो दूरियाँ मिलती हैं: एड़ियों से, यही स्कोर है, और गेंद छोड़ने की जगह से। तीन प्रयास।",
    ],
  },
  sprint_30m: {
    en: [
      "Put the phone on a stand or a fixed surface at the side of the track, in landscape, about 25 to 28 m back and level with the middle of the track, so both lines are in the picture.",
      "Mark the start and finish lines 30 m apart. On the camera screen tap Start line, then the line in the picture; the same for Finish line.",
      "One athlete at a time stands still behind the start line. Nobody else moves in the picture.",
      "Press Start, then the red button, then say ready, go. The athlete runs through the finish line.",
      "Two trials; the best counts. Keep recording until the athlete is past the finish line, then press the round Stop button.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर ट्रैक के किनारे रखें, लैंडस्केप में, लगभग 25 से 28 मीटर पीछे और ट्रैक के बीच के सामने, ताकि दोनों रेखाएँ तस्वीर में हों।",
      "शुरुआती और फ़िनिश रेखाएँ 30 मीटर दूर बनाएँ। कैमरा स्क्रीन पर शुरुआती रेखा दबाएँ, फिर तस्वीर में रेखा पर टैप करें; फ़िनिश रेखा के लिए भी यही।",
      "एक समय में एक एथलीट शुरुआती रेखा के पीछे स्थिर खड़ा हो। तस्वीर में कोई और न हिले।",
      "Start दबाएँ, फिर लाल बटन, फिर बोलें तैयार, शुरू। एथलीट फ़िनिश रेखा के पार दौड़े।",
      "दो प्रयास; सबसे अच्छा गिना जाता है। एथलीट के फ़िनिश रेखा पार करने तक रिकॉर्डिंग चलने दें, फिर गोल Stop बटन दबाएँ।",
    ],
  },
  shuttle_run: {
    en: [
      "Put the phone on a stand or a fixed surface, in landscape, about 8 to 10 m back and level with the middle of the course, so both lines, 10 m apart, are in the picture.",
      "On the camera screen tap Start line, then the line in the picture; the same for Far line.",
      "One athlete at a time stands behind the start line.",
      "Run to the far line, touch it with one hand, return and touch the start line, and repeat. On the fourth run cross the start line (40 m in all).",
      "Press Start, then the red button. One attempt. The result is always amber because a hand touching the line cannot be seen.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर रखें, लैंडस्केप में, लगभग 8 से 10 मीटर पीछे और कोर्स के बीच के सामने, ताकि 10 मीटर दूर दोनों रेखाएँ तस्वीर में हों।",
      "कैमरा स्क्रीन पर शुरुआती रेखा दबाएँ, फिर तस्वीर में रेखा पर टैप करें; दूर की रेखा के लिए भी यही।",
      "एक समय में एक एथलीट शुरुआती रेखा के पीछे खड़ा हो।",
      "दूर की रेखा तक दौड़ें, एक हाथ से छुएँ, लौटकर शुरुआती रेखा छुएँ, और दोहराएँ। चौथी दौड़ में शुरुआती रेखा पार करें (कुल 40 मीटर)।",
      "Start दबाएँ, फिर लाल बटन। एक प्रयास। नतीजा हमेशा पीला रहता है क्योंकि रेखा पर हाथ का स्पर्श दिखाई नहीं देता।",
    ],
  },
  sit_ups: {
    en: [
      "Put the phone on a stand or a fixed surface, side-on, about 2 to 2.5 m away and 30 to 50 cm above the floor, so the whole body, the mat and the partner's hands are in the picture.",
      "Measure the height by camera first, in the same session; without it the heel check is amber.",
      "The athlete lies on the back, knees bent under 90 degrees, heels within 30 cm of the buttocks, fingers clasped behind the neck, elbows on the floor, the partner holding the feet.",
      "Press Start, then the red button. After ready and go, curl up until the elbows touch the knees and come back with the elbows flat before the next one. 45 seconds.",
      "One attempt. A sit-up does not count if the fingers come apart, an elbow pushes off the floor or the elbows do not return flat.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर रखें, बगल से, लगभग 2 से 2.5 मीटर दूर और फ़र्श से 30 से 50 cm ऊपर, ताकि पूरा शरीर, मैट और साथी के हाथ तस्वीर में हों।",
      "पहले उसी सत्र में कैमरे से ऊँचाई नापें; इसके बिना एड़ी की जाँच पीली रहती है।",
      "एथलीट पीठ के बल लेटे, घुटने 90 डिग्री से कम मुड़े, एड़ियाँ कूल्हों से 30 cm के भीतर, उँगलियाँ सिर के पीछे गुँथी, कोहनियाँ फ़र्श पर, साथी पैर पकड़े।",
      "Start दबाएँ, फिर लाल बटन। तैयार और शुरू के बाद, कोहनियाँ घुटनों को छूने तक उठें और अगले से पहले कोहनियाँ समतल लौटाएँ। 45 सेकंड।",
      "एक प्रयास। उँगलियाँ खुलें, कोहनी फ़र्श से धक्का दे, या कोहनियाँ समतल न लौटें तो सिट-अप नहीं गिना जाता।",
    ],
  },
  endurance_run: {
    en: [
      "Put the phone on a stand or a fixed surface 5 to 10 m from the start and finish line, in landscape, with the line in view and the battery fully charged.",
      "On the camera screen tap Start and finish line, then the line in the picture. Choose 2 laps of 400 m or 4 laps of 200 m.",
      "One athlete at a time stands still behind the line.",
      "Press Start, then the red button, then give the start signal. The recording stops by itself after the finish, or 17 minutes after it starts. One attempt.",
    ],
    hi: [
      "फ़ोन को स्टैंड या स्थिर सतह पर शुरुआती/फ़िनिश रेखा से 5 से 10 मीटर दूर रखें, लैंडस्केप में, रेखा दिखे और बैटरी पूरी चार्ज हो।",
      "कैमरा स्क्रीन पर शुरू और फ़िनिश रेखा दबाएँ, फिर तस्वीर में रेखा पर टैप करें। 400 मीटर के 2 चक्कर या 200 मीटर के 4 चक्कर चुनें।",
      "एक समय में एक एथलीट रेखा के पीछे स्थिर खड़ा हो।",
      "Start दबाएँ, फिर लाल बटन, फिर शुरू का संकेत दें। रिकॉर्डिंग फ़िनिश के बाद अपने आप रुकती है, या शुरू होने के 17 मिनट बाद। एक प्रयास।",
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
