// Texts: how a valid result was measured.

/** @satisfies {Record<string, import("../reasons.js").Entry>} */
export const METHODS = {
  // ---- Parts of a sentence: why the torso was not read at the finish ----
  FINISH_WHY_NO_POSE: {
    kind: "part",
    en: "the pose AI was not read near the line (it may still have been loading, or the athlete was too small or hidden)",
    hi: "लाइन के पास पोज़ AI पढ़ा नहीं गया (शायद अभी लोड हो रहा था, या एथलीट बहुत छोटा या छिपा था)",
  }, // NEW-HI

  FINISH_WHY_TOO_FEW: {
    kind: "part",
    en: "fewer than two usable pose frames near the line",
    hi: "लाइन के पास दो से कम उपयोगी पोज़ फ़्रेम थे",
  }, // NEW-HI

  // NEW-HI
  FINISH_WHY_NO_CROSSING: {
    kind: "part",
    en: "the torso was not seen on both sides of the line",
    hi: "धड़ लाइन के दोनों ओर नहीं दिखा",
  },

  FINISH_WHY_GAP: {
    kind: "part",
    en: "the pose frames around the crossing were too far apart",
    hi: "लाइन पार करने के आसपास के पोज़ फ़्रेम बहुत दूर-दूर थे",
  }, // NEW-HI

  FINISH_WHY_DISAGREE: {
    kind: "part",
    en: "the pose and the motion disagreed by more than half a second (the wrong person may have been followed)",
    hi: "पोज़ और गति में आधे सेकंड से अधिक अंतर था (शायद गलत व्यक्ति को देखा गया)",
  }, // NEW-HI

  FINISH_WHY_UNKNOWN: { kind: "part", en: "the pose AI could not be read", hi: "पोज़ AI पढ़ा नहीं जा सका" }, // NEW-HI

  FOUL_2A: { kind: "part", en: "hands unclasped from neck/head", hi: "हाथ गर्दन/सिर से हटे" }, // NEW-HI

  FOUL_2B_PUSHOFF: {
    kind: "part",
    en: "pushed off the floor with the elbow during the rise",
    hi: "उठते समय कोहनी से ज़मीन को धक्का दिया",
  }, // NEW-HI

  FOUL_2B_PARTIAL: { kind: "part", en: "partial curl", hi: "अधूरा कर्ल" }, // NEW-HI

  // (Old stored results carry FOUL_2B_KNEES; from the owner decision of 8 Dec the same check is INCOMPLETE_REP, not
  // a rule foul.)
  FOUL_2B_KNEES: { kind: "part", en: "elbows did not reach the knees", hi: "कोहनी घुटनों तक नहीं पहुँची" }, // NEW-HI

  FOUL_2C: { kind: "part", en: "elbows did not return flat to the floor", hi: "कोहनी ज़मीन पर सीधी वापस नहीं आई" }, // NEW-HI

  // ---- Methods: how a valid result was measured ----
  METHOD_HEIGHT_A4: {
    kind: "method",
    en: "Height: {h:1} cm (A4 marker scale, unvalidated) · Dist {distM:2} m · {frames} frames median",
    hi: "ऊँचाई: {h:1} cm (A4 मार्कर स्केल, अप्रमाणित) · दूरी {distM:2} m · {frames} फ़्रेम की माध्यिका",
  }, // NEW-HI

  METHOD_HEIGHT_WALL: {
    kind: "method",
    en: "Height: {h:1} cm (wall reference, unvalidated) · Dist {distM:2} m · {frames} frames median",
    hi: "ऊँचाई: {h:1} cm (दीवार संदर्भ, अप्रमाणित) · दूरी {distM:2} m · {frames} फ़्रेम की माध्यिका",
  }, // NEW-HI

  METHOD_HEIGHT_TAPE: {
    kind: "method",
    en: "Height: {h:1} cm (tape/person reference, unvalidated) · Dist {distM:2} m · {frames} frames median",
    hi: "ऊँचाई: {h:1} cm (टेप/व्यक्ति संदर्भ, अप्रमाणित) · दूरी {distM:2} m · {frames} फ़्रेम की माध्यिका",
  }, // NEW-HI

  METHOD_HEIGHT_DISTANCE: {
    kind: "method",
    en: "Height: {h:1} cm (assumes camera distance, unvalidated) · Dist {distM:2} m · {frames} frames median",
    hi: "ऊँचाई: {h:1} cm (कैमरे की दूरी मानकर, अप्रमाणित) · दूरी {distM:2} m · {frames} फ़्रेम की माध्यिका",
  }, // NEW-HI

  METHOD_SIT_REACH_RULER: {
    kind: "method",
    en: "Rung 1/2 Ruler · Held reach {score:1} cm (tape reading, 23 cm = heel line)",
    hi: "रूलर स्केल · रोकी गई पहुँच {score:1} cm (टेप रीडिंग, 23 cm = एड़ी की रेखा)",
  }, // NEW-HI

  METHOD_SIT_REACH_SEGMENT: {
    kind: "method",
    en: "Rung 3 Segment Scale · Held reach {score:1} cm (tape reading, 23 cm = heel line)",
    hi: "शरीर-खंड स्केल · रोकी गई पहुँच {score:1} cm (टेप रीडिंग, 23 cm = एड़ी की रेखा)",
  }, // NEW-HI

  METHOD_SPRINT_TORSO: {
    kind: "method",
    en: "AI motion timing · first movement → torso at the finish line · {frameMs:0} ms per frame",
    hi: "AI गति टाइमिंग · पहली हरकत → फ़िनिश रेखा पर धड़ · {frameMs:0} ms प्रति फ़्रेम",
  }, // NEW-HI

  METHOD_SPRINT_MOTION: {
    kind: "method",
    en: "AI motion timing · first movement → motion centre at the finish line (torso not read) · {frameMs:0} ms per frame",
    hi: "AI गति टाइमिंग · पहली हरकत → फ़िनिश रेखा पर गति का केंद्र (धड़ नहीं पढ़ा) · {frameMs:0} ms प्रति फ़्रेम",
  }, // NEW-HI

  METHOD_SHUTTLE_TORSO: {
    kind: "method",
    en: "AI motion timing · first movement → torso over the start line after 4 lengths · {frameMs:0} ms per frame",
    hi: "AI गति टाइमिंग · पहली हरकत → 4 चरणों के बाद शुरुआती रेखा पर धड़ · {frameMs:0} ms प्रति फ़्रेम",
  }, // NEW-HI

  METHOD_SHUTTLE_MOTION: {
    kind: "method",
    en: "AI motion timing · first movement → motion centre over the start line after 4 lengths · {frameMs:0} ms per frame",
    hi: "AI गति टाइमिंग · पहली हरकत → 4 चरणों के बाद शुरुआती रेखा पर गति का केंद्र · {frameMs:0} ms प्रति फ़्रेम",
  }, // NEW-HI

  METHOD_BALL: {
    kind: "method",
    en: "AI ball tracking · first ground contact {m:2} m from the line · scale from the marker at {refM} m",
    hi: "AI गेंद ट्रैकिंग · ज़मीन से पहला संपर्क रेखा से {m:2} m · {refM} m पर मार्कर से स्केल",
  }, // NEW-HI

  METHOD_ENDURANCE: {
    kind: "method",
    en: "AI lap timing · {laps} crossings of the line over 800 m ({lapM} m laps) · {frameMs:0} ms per frame",
    hi: "AI चक्कर टाइमिंग · 800 m में रेखा के {laps} बार पार ({lapM} m के चक्कर) · {frameMs:0} ms प्रति फ़्रेम",
  }, // NEW-HI

  METHOD_VJUMP: {
    kind: "method",
    en: "AI Reach Jump · jump reach − standing reach {jumpCm:1} cm · Ankle lift {ankleCm:1} cm · Flight {flightMs:0} ms",
    hi: "AI रीच जंप · जंप रीच − स्टैंडिंग रीच {jumpCm:1} cm · टखने का उठाव {ankleCm:1} cm · हवा में {flightMs:0} ms",
  }, // NEW-HI

  METHOD_BJUMP: {
    kind: "method",
    en: "AI Broad Jump (Toe-to-Heel) · {jumpCm:1} cm · Two-foot lift +{liftCm:1} cm · Knee {kneeDeg:0}°",
    hi: "AI ब्रॉड जंप (पंजे से एड़ी) · {jumpCm:1} cm · दोनों पैरों का उठाव +{liftCm:1} cm · घुटना {kneeDeg:0}°",
  }, // NEW-HI

  METHOD_SITUPS: {
    kind: "method",
    en: "AI State Machine ({windowSec}s window) · {counted}/{reps} valid reps · Knees {kneeDeg:0}°",
    hi: "AI स्टेट मशीन ({windowSec} सेकंड की अवधि) · {counted}/{reps} मान्य सिट-अप · घुटने {kneeDeg:0}°",
  }, // NEW-HI

  METHOD_MANUAL_ENTRY: { kind: "method", en: "Assessor Protocol Entry", hi: "मूल्यांकनकर्ता द्वारा प्रोटोकॉल प्रविष्टि" }, // NEW-HI

  METHOD_MANUAL_OVERRIDE: { kind: "method", en: "Rung 5 Manual Override", hi: "हाथ से बदला गया मान (अंतिम विकल्प)" }, // NEW-HI
};
