// @ts-nocheck
// The ten tests: name, number, unit, how each is measured.
import { state } from "../app/state.js";
import { rules } from "../protocol/active.js";
import { captureLimits } from "../protocol/limits.js";
import { t } from "../shared/i18n.js";

// the camera tests filmed with the phone sideways (a lane or a track across the picture); every other screen is
// used upright
export const LANDSCAPE_TESTS = ["broad_jump", "sprint_30m", "shuttle_run", "endurance_run", "medicine_ball_throw"];

export const BATTERY_TESTS = [
  {
    number: 1,
    key: "height",
    nameEn: "Height",
    nameHi: "ऊँचाई (Height)",
    unit: "cm",
    mode: "AI",
    isPhoto: false,
    guideEn:
      "SAI wall stadiometer method: put the phone on a stand or a fixed surface about 2.5 m from the wall at waist height, level. The teacher locks the wall once (floor line + 150 cm mark + lens height). The athlete is barefoot and stands straight with heels, buttocks and upper back touching the wall, feet together, arms by the sides with palms facing the thighs. Tell the athlete to stretch up without raising the heels and to hold a full breath. Full body, head to heels, in frame.",
    guideHi:
      "SAI दीवार स्टेडियोमीटर: फ़ोन को स्टैंड या स्थिर सतह पर दीवार से लगभग 2.5 m पर कमर की ऊँचाई पर समतल रखें। शिक्षक एक बार दीवार लॉक करें (फ़र्श की रेखा + 150 cm निशान + कैमरे की ऊँचाई)। एथलीट नंगे पैर सीधा खड़ा हो; एड़ियाँ, नितंब और ऊपरी पीठ दीवार से सटी हों, पैर साथ-साथ, बाँहें बगल में, हथेलियाँ जाँघों की ओर। एथलीट को बिना एड़ियाँ उठाए ऊपर तनने और पूरी साँस रोकने को कहें। सिर से एड़ी तक पूरा शरीर फ्रेम में हो।",
  },
  {
    number: 2,
    key: "weight",
    nameEn: "Weight",
    nameHi: "वज़न (Weight)",
    minSec: 0,
    maxSec: 0,
    minMB: 0.1,
    maxMB: 1,
    unit: "kg",
    mode: "Manual",
    isPhoto: true,
    guideEn:
      "Athlete stands barefoot at the centre of the scale in minimal clothing, still, arms by the sides. Record the weight from the display, rounded to the nearest kg.",
    guideHi: "एथलीट कम कपड़ों में नंगे पैर मशीन के बीच में स्थिर खड़ा हो, हाथ बगल में। डिस्प्ले से वज़न नज़दीकी किलोग्राम तक दर्ज करें।",
  },
  {
    number: 3,
    key: "sit_and_reach",
    nameEn: "Sit and Reach",
    nameHi: "सिट एंड रीच (Sit & Reach)",
    unit: "cm",
    mode: "AI",
    isPhoto: false,
    guideEn:
      "The phone firmly on a stand in front of the feet, about 1 m high and 2.5 m away. The athlete's measured height gives the size, no tape is needed. Bare feet. Stand facing the phone, then sit on the same spot, feet towards the phone, legs straight in a V, heels about 30 cm apart, toes up, hands on the thighs. Reach slowly along the floor between the feet, palms down, hands together, and hold the farthest point for 2 seconds. No bouncing. 23 cm is the heel line. Three attempts from the same position, best counts.",
    guideHi:
      "फ़ोन पैरों के सामने स्टैंड पर पक्का, लगभग 1 मीटर ऊँचा और 2.5 मीटर दूर। माप एथलीट की नापी हुई ऊँचाई से मिलता है, टेप की ज़रूरत नहीं। नंगे पैर। फ़ोन की ओर मुँह करके खड़े हों, फिर उसी जगह बैठें: पैर फ़ोन की ओर, सीधे V आकार में, एड़ियाँ लगभग 30 cm दूर, पंजे ऊपर, हाथ जाँघों पर। हथेलियाँ नीचे, हाथ साथ, पैरों के बीच फ़र्श पर धीरे पहुँचें और सबसे दूर बिंदु पर 2 सेकंड रुकें। झटका नहीं। 23 cm एड़ी की रेखा है। एक ही स्थिति से तीन प्रयास, सर्वश्रेष्ठ गिना जाएगा।",
  },
  {
    number: 4,
    key: "vertical_jump",
    nameEn: "Standing Vertical Jump",
    nameHi: "स्टैंडिंग वर्टिकल जंप",
    unit: "cm",
    mode: "AI",
    isPhoto: false,
    guideEn:
      "Stand side-on to the phone, straight, arms down. The size comes from the measured height: no sheet, no wall, no tape. 1) Raise one arm fully overhead, heels down, and hold still for 3 seconds. That is the standing reach. 2) Then jump straight up from the spot, with no shuffling or approach steps, and reach as high as you can. Score = jump reach minus standing reach. Three attempts, best counts.",
    guideHi:
      "फ़ोन के बगल से, सीधे, हाथ नीचे रखकर खड़े हों। आकार नापी हुई ऊँचाई से मिलता है: न शीट, न दीवार, न टेप। 1) एक हाथ सिर के ऊपर पूरा उठाएँ, एड़ियाँ ज़मीन पर, 3 सेकंड स्थिर रहें। यही स्टैंडिंग रीच है। 2) फिर उसी जगह से, बिना कदम लिए, सीधा ऊपर कूदें और जितना ऊँचा हो सके पहुँचें। स्कोर = जंप रीच घटा स्टैंडिंग रीच। तीन प्रयास, सबसे अच्छा गिना जाएगा।",
  },
  {
    number: 5,
    key: "broad_jump",
    nameEn: "Standing Broad Jump",
    nameHi: "स्टैंडिंग ब्रॉड जंप",
    unit: "cm",
    mode: "AI",
    isPhoto: false,
    guideEn:
      "Side profile view; put the phone on a stand or a fixed surface. Stand still with the feet slightly apart; where the toes are is the take-off line, and the app draws it. Take off with both feet, swinging the arms and bending the knees, and land on both feet without falling backward. The distance is measured from the take-off line to the back of the heels (the nearest point of contact). Three attempts, one after the other; the greatest distance counts.",
    guideHi:
      "बगल से कैमरा रखें; फ़ोन को स्टैंड या स्थिर सतह पर रखें। पैर थोड़े खुले रखकर स्थिर खड़े हों; जहाँ पंजे हैं वही टेक-ऑफ रेखा है, और ऐप उसे बनाता है। बाँहें झुलाते और घुटने मोड़ते हुए दोनों पैरों से कूदें और पीछे गिरे बिना दोनों पैरों पर उतरें। दूरी टेक-ऑफ रेखा से एड़ियों के पिछले हिस्से (सबसे नज़दीकी संपर्क बिंदु) तक नापी जाती है। तीन प्रयास, एक के बाद एक; सबसे अधिक दूरी गिनी जाएगी।",
  },
  {
    number: 6,
    key: "medicine_ball_throw",
    nameEn: "Backward Overhead Medicine Ball Throw",
    nameHi: "बैकवर्ड ओवरहेड मेडिसिन बॉल थ्रो",
    unit: "cm",
    mode: "AI",
    isPhoto: false,
    guideEn:
      "Backward overhead throw. Put the phone on a stand to the side of the throwing lane, in landscape, about 1 m high and 10 m away, so the athlete, the whole flight and the landing are in the picture. The athlete stands side-on to the phone with the back to the throw. Wind-up (KHOJ Test 6): hold the ball in both hands with the arms straight, raise it to chest height, then swing it down between the legs by bending the knees. Without any pause bring it back over and behind the head and release it above the head, leaning back with the legs, hips and body extended in a backward arch. Falling backward after the release is allowed. Ball: 2 kg for males, 1 kg for females. The app reads the ball's flight from the recording and gives the distance from the heels to the first contact with the ground, and beside it the distance from the point of release. Three attempts, the best counts.",
    guideHi:
      "पीछे की ओर सिर के ऊपर से थ्रो। फ़ोन को थ्रो लेन के बगल में स्टैंड पर रखें, लैंडस्केप में, लगभग 1 मीटर ऊँचा और 10 मीटर दूर, ताकि एथलीट, पूरी उड़ान और गिरने की जगह तस्वीर में हों। एथलीट फ़ोन की ओर बगल से, पीठ थ्रो की दिशा में करके खड़ा हो। वाइंड-अप (KHOJ टेस्ट 6): गेंद दोनों हाथों में सीधी बाँहों से पकड़ें, छाती तक उठाएँ, फिर घुटने मोड़ते हुए टाँगों के बीच नीचे झुलाएँ। बिना रुके उसे सिर के ऊपर और पीछे ले जाएँ और शरीर को पीछे की ओर मोड़ते हुए सिर के ऊपर छोड़ें। छोड़ने के बाद पीछे गिरना मान्य है। गेंद: पुरुष 2 kg, महिला 1 kg। ऐप रिकॉर्डिंग से गेंद की उड़ान पढ़ता है और एड़ियों से ज़मीन के पहले संपर्क तक की दूरी देता है, और साथ में छोड़ने की जगह से दूरी। तीन प्रयास, सबसे अच्छा गिना जाता है।",
  },
  {
    number: 7,
    key: "sprint_30m",
    nameEn: "30 m Run",
    nameHi: "30 मीटर दौड़",
    unit: "s",
    mode: "AI",
    isPhoto: false,
    guideEn:
      "Put the phone on a stand or a fixed surface at the side of the track, in landscape and far enough back that the start line and the finish line are both in view. Tap the start line and the finish line on the screen; the lines must be 30 m apart. The athlete stands still behind the start line. Start recording, then give “ready” and “go”. Timing starts at the first visible movement and stops when the torso reaches the finish line. One athlete at a time, two trials, best time counts, in seconds to two decimals.",
    guideHi:
      "फ़ोन को ट्रैक के किनारे स्टैंड या स्थिर सतह पर रखें, लैंडस्केप में, इतनी दूर कि शुरुआती और फ़िनिश दोनों रेखाएँ दिखें। स्क्रीन पर शुरुआती और फ़िनिश रेखा पर टैप करें; दोनों रेखाएँ 30 मीटर दूर होनी चाहिए। एथलीट शुरुआती रेखा के पीछे स्थिर खड़ा हो। रिकॉर्डिंग शुरू करें, फिर “रेडी” और “गो” कहें। पहली दिखने वाली हरकत पर समय शुरू और धड़ के फ़िनिश रेखा पर पहुँचने पर रुकेगा। एक समय में एक एथलीट, दो प्रयास, सर्वश्रेष्ठ समय, सेकंड में दो दशमलव तक।",
  },
  {
    number: 8,
    key: "shuttle_run",
    nameEn: "4 × 10 m Shuttle Run",
    nameHi: "4 × 10 मीटर शटल रन",
    unit: "s",
    mode: "AI",
    isPhoto: false,
    guideEn:
      "Put the phone on a stand or a fixed surface at the side of the course, in landscape, so both lines 10 m apart are in view. Tap the start line and the far line on the screen. One athlete runs at a time. The athlete stands still behind the start line. On “GO” run to the far line, touch it with one hand, turn, return and touch the start line, repeat for three runs, and on the fourth run cross the start line as fast as possible (40 m in total). One attempt, in seconds to two decimals. Touching the lines cannot be verified from video, so this result is marked amber.",
    guideHi:
      "फ़ोन को कोर्स के किनारे स्टैंड या स्थिर सतह पर रखें, लैंडस्केप में ताकि 10 मीटर दूर दोनों रेखाएँ दिखें। स्क्रीन पर शुरुआती रेखा और दूर वाली रेखा पर टैप करें। एक समय में एक एथलीट दौड़े। एथलीट शुरुआती रेखा के पीछे स्थिर खड़ा हो। “गो” पर दूर की रेखा तक दौड़ें, एक हाथ से छुएँ, मुड़ें, लौटकर शुरुआती रेखा छुएँ, तीन बार दोहराएँ और चौथी बार शुरुआती रेखा पार करें (कुल 40 मीटर)। एक प्रयास, सेकंड में दो दशमलव तक। रेखाओं को छूना वीडियो से जाँचा नहीं जा सकता, इसलिए यह परिणाम पीला चिह्नित है।",
  },
  {
    number: 9,
    key: "sit_ups",
    nameEn: "Sit-Ups",
    nameHi: "सिट-अप्स (Sit-Ups)",
    unit: "reps",
    mode: "AI",
    isPhoto: false,
    guideEn:
      "Side view; put the phone on a stand or a fixed surface. Lie on your back, knees bent below 90°, heels within 30 cm of the buttocks, fingers clasped behind the neck, elbows on the floor, feet held by a partner. Curl up until the elbows touch the knees, then return with the elbows flat before the next sit-up. 45 seconds, one trial. A sit-up does not count if the fingers come unclasped (2a), an elbow pushes off the floor (2b), or the elbows do not return flat (2c).",
    guideHi:
      "साइड व्यू; फ़ोन को स्टैंड या स्थिर सतह पर रखें। पीठ के बल लेटें, घुटने 90° से कम मुड़े, एड़ियाँ नितंब से 30 cm के भीतर, उँगलियाँ गर्दन के पीछे जुड़ी, कोहनियाँ ज़मीन पर, पैर साथी ने पकड़े हों। कोहनियाँ घुटनों से छूने तक उठें, फिर अगले सिट-अप से पहले कोहनियाँ ज़मीन पर सपाट लाएँ। 45 सेकंड, एक प्रयास। उँगलियाँ खुलें (2a), कोहनी से ज़मीन को धक्का दें (2b), या कोहनियाँ सपाट न लौटें (2c) तो सिट-अप नहीं गिना जाएगा।",
  },
  {
    number: 10,
    key: "endurance_run",
    nameEn: "800 m Endurance Run",
    nameHi: "800 मीटर एंड्योरेंस रन",
    unit: "s",
    mode: "AI",
    isPhoto: false,
    guideEn:
      "Put the phone on a stand or a fixed surface beside the start and finish line, in landscape, with the line in view, and tap the line on the screen. Choose the lap length: 400 m (2 laps) or 200 m (4 laps); with no track, mark a 400 m or 200 m loop and check it with a measuring wheel. One athlete runs at a time. The athlete stands still behind the line. On “ready” and the starting signal, run 800 m as fast as possible. Timing starts at the first movement and stops when the torso crosses the line after the last lap. One attempt (the assessor may allow a retake). Recording stops by itself 17 minutes after it starts. The time is recorded in minutes and seconds.",
    guideHi:
      "फ़ोन को शुरुआती/फ़िनिश रेखा के पास स्टैंड या स्थिर सतह पर रखें, लैंडस्केप में, रेखा फ्रेम में हो, और स्क्रीन पर रेखा पर टैप करें। चक्कर की लंबाई चुनें: 400 मीटर (2 चक्कर) या 200 मीटर (4 चक्कर); ट्रैक न हो तो 400 या 200 मीटर का लूप चिह्नित करें और मेज़रिंग व्हील से जाँचें। एक समय में एक एथलीट दौड़े। एथलीट रेखा के पीछे स्थिर खड़ा हो। “रेडी” और शुरुआती संकेत पर 800 मीटर पूरी गति से दौड़ें। पहली हरकत पर समय शुरू, अंतिम चक्कर के बाद धड़ के रेखा पार करने पर रुकेगा। एक प्रयास (मूल्यांकनकर्ता दोबारा की अनुमति दे सकता है)। रिकॉर्डिंग शुरू होने के 17 मिनट बाद अपने आप रुक जाती है। समय मिनट और सेकंड में दर्ज होता है।",
  },
];

// The recording limits (minimum and maximum seconds and megabytes) come from src/protocol/limits.js alone, so the
// page keeps no copy.
for (const b of BATTERY_TESTS) {
  const l = captureLimits(b.key);
  if (l) Object.assign(b, l);
}

export const TKEY = {
  height: "height",
  weight: "weight",
  sit_and_reach: "sitreach",
  vertical_jump: "vjump",
  broad_jump: "bjump",
  medicine_ball_throw: "mball",
  sprint_30m: "sprint",
  shuttle_run: "shuttle",
  sit_ups: "situps",
  endurance_run: "run",
};

export const TESTS = BATTERY_TESTS.map(b => ({
  id: TKEY[b.key],
  key: b.key,
  n: b.number,
  en: b.nameEn,
  hi: b.nameHi,
  u: b.unit,
  m: b.mode === "AI" ? "ai" : b.mode === "Planned" ? "planned" : "manual",
  b,
}));

export const GROUPS = [
  { k: "body", n: ["Body measures", "शरीर माप"], ids: ["height", "weight"] },
  { k: "flex", n: ["Flexibility", "लचीलापन"], ids: ["sitreach"] },
  { k: "pow", n: ["Strength and power", "शक्ति और पावर"], ids: ["vjump", "bjump", "mball"] },
  { k: "spd", n: ["Speed and agility", "गति और चपलता"], ids: ["sprint", "shuttle"] },
  { k: "end", n: ["Core and endurance", "कोर और सहनशक्ति"], ids: ["situps", "run"] },
];

export const UNIT = { cm: "cm", kg: "kg", s: "s", reps: "reps" };

export const tN = te => (state.lang === "hi" ? te.hi : te.en);

// Rulings C39 and C42: no manual fallback or override for AI-measured tests. Only height and weight may be typed in;
// medicine ball and endurance stay manual only until their AI measurement exists.
export const canManual = te => te.m === "manual" || te.id === "height";

export const dT = id => TESTS.find(x => x.id === id);

export function tname(a, te) {
  return tN(te);
}

export function tsub(a, te) {
  if (te.id === "situps") {
    const w = rules(a.raw).sitUpWindowSec;
    return (w == null ? "?" : w) + " s " + t("window", "समय");
  }
  if (te.id === "mball") {
    const kg = rules(a.raw).ballKg;
    return kg == null ? "" : kg + " kg " + t("ball", "बॉल");
  }
  return "";
}
