// Texts: the detail lines behind a result, the attempts and the assessor's retake.

/** @satisfies {Record<string, import("../reasons.js").Entry>} */
export const DETAILS = {
  // ---- Audit lines: the detail behind a result ----
  AUDIT_HEIGHT: {
    kind: "audit",
    en: "Standing height {h:1} cm · Dist {distM:2} m · Body {bodyPx:0} px × {cmPerPx:4} cm/px · vertex: {vertex} · spread {spread:1} cm · build {build}",
    hi: "सीधे खड़े होने की ऊँचाई {h:1} cm · दूरी {distM:2} m · शरीर {bodyPx:0} px × {cmPerPx:4} cm/px · शीर्ष: {vertex} · अंतर {spread:1} cm · बिल्ड {build}",
  }, // NEW-HI

  AUDIT_HEIGHT_SCALE: { kind: "audit", en: "Scale from: {scale}", hi: "स्केल का स्रोत: {scale}" }, // NEW-HI

  AUDIT_HEIGHT_OFF_WALL: {
    kind: "audit",
    en: "Standing {cm:0} cm off the wall (corrected)",
    hi: "दीवार से {cm:0} cm दूर खड़े (सुधारा गया)",
  }, // NEW-HI

  AUDIT_HEIGHT_POSTURE_UNVERIFIED: {
    kind: "audit",
    en: "Posture not verified (legs not in view)",
    hi: "खड़े होने की जाँच नहीं हुई (पैर फ़्रेम में नहीं)",
  }, // NEW-HI

  AUDIT_SITREACH: {
    kind: "audit",
    en: "{score:1} cm (tape reading, 23 cm = heel line) · Excursion {excursion:1} cm · Hold {holdSec:2} s · Knee at least {kneeDeg:0}° PASS",
    hi: "{score:1} cm (टेप रीडिंग, 23 cm = एड़ी की रेखा) · आगे की गति {excursion:1} cm · ठहराव {holdSec:2} s · घुटना कम से कम {kneeDeg:0}° ठीक",
  }, // NEW-HI

  AUDIT_TIMING_SPRINT: {
    kind: "audit",
    en: "{time:2} s · {frames} frames · {gaps} tracking gaps · start signal {ratio:1} times the noise",
    hi: "{time:2} s · {frames} फ़्रेम · {gaps} ट्रैकिंग अंतराल · शुरुआत का संकेत शोर का {ratio:1} गुना",
  }, // NEW-HI

  AUDIT_TIMING_SHUTTLE: {
    kind: "audit",
    en: "Total {time:2} s · legs {legs:2: + } s · start signal {ratio:1} times the noise",
    hi: "कुल {time:2} s · चरण {legs:2: + } s · शुरुआत का संकेत शोर का {ratio:1} गुना",
  }, // NEW-HI

  AUDIT_TIMING_RUN: {
    kind: "audit",
    en: "{time:mmss} · laps {lapTimes:mmss: · } · start signal {ratio:1} times the noise",
    hi: "{time:mmss} · चक्कर {lapTimes:mmss: · } · शुरुआत का संकेत शोर का {ratio:1} गुना",
  }, // NEW-HI

  AUDIT_LANDING: {
    kind: "audit",
    en: "{m:2} m · {airPoints} tracked points in flight",
    hi: "{m:2} m · उड़ान में {airPoints} ट्रैक किए बिंदु",
  }, // NEW-HI

  AUDIT_JUMP: {
    kind: "audit",
    en: "Jump #{n}: {jumpCm:1} cm (Ankles +{ankleCm:1} cm · Hips +{hipCm:1} cm · Shoulders +{shCm:1} cm · Airborne {flightMs:0} ms)",
    hi: "जंप #{n}: {jumpCm:1} cm (टखने +{ankleCm:1} cm · कूल्हे +{hipCm:1} cm · कंधे +{shCm:1} cm · हवा में {flightMs:0} ms)",
  }, // NEW-HI

  AUDIT_BJUMP: {
    kind: "audit",
    en: "Valid two-foot jump: {jumpCm:1} cm (Toe to heel {toeHeelCm:1} cm · Body travel {travelCm:1} cm · Lift +{liftCm:1} cm · Landing spread {spreadCm:1} cm)",
    hi: "मान्य दो-पैर की कूद: {jumpCm:1} cm (पंजे से एड़ी {toeHeelCm:1} cm · शरीर की चाल {travelCm:1} cm · उठाव +{liftCm:1} cm · उतरते समय पैरों का फैलाव {spreadCm:1} cm)",
  }, // NEW-HI

  // NEW-HI
  AUDIT_MANUAL: {
    kind: "audit",
    en: "The assessor entered {value} {unit}",
    hi: "मूल्यांकनकर्ता ने {value} {unit} दर्ज किया",
  },

  // ---- Attempts and the assessor's retake (ruling C23; KHOJ: best of the permitted attempts). The reasons an
  // assessor may give are listed in src/protocol/retake.js ----
  RETAKE_INTERRUPTED: {
    kind: "part",
    en: "Interrupted: someone or something got in the way",
    hi: "बाधा: किसी व्यक्ति या वस्तु के कारण रुकावट आई",
  }, // NEW-HI

  RETAKE_EQUIPMENT: {
    kind: "part",
    en: "Equipment or marking fault (tape, line, scale, ball, stopwatch or mat)",
    hi: "उपकरण या निशान में गड़बड़ी (टेप, रेखा, स्केल, गेंद, स्टॉपवॉच या मैट)",
  }, // NEW-HI

  RETAKE_CAPTURE: {
    kind: "part",
    en: "Recording problem: the athlete was not in view or the phone moved",
    hi: "रिकॉर्डिंग की समस्या: एथलीट फ्रेम में नहीं था या फ़ोन हिल गया",
  }, // NEW-HI

  RETAKE_SIGNAL: {
    kind: "part",
    en: "The athlete did not hear or understand the start signal or the instruction",
    hi: "एथलीट ने शुरू का संकेत या निर्देश सुना या समझा नहीं",
  }, // NEW-HI

  RETAKE_ENTRY: { kind: "part", en: "A reading was misread or mistyped", hi: "रीडिंग ग़लत पढ़ी या ग़लत दर्ज हुई" }, // NEW-HI

  // NEW-HI
  RETAKE_OTHER: {
    kind: "part",
    en: "Another reason, in the assessor's judgement",
    hi: "अन्य कारण, मूल्यांकनकर्ता के निर्णय से",
  },

  AUDIT_RETAKE: {
    kind: "audit",
    en: "Attempt {n} set aside by the assessor: retake, not a fair opportunity ({why:code})",
    hi: "प्रयास {n} मूल्यांकनकर्ता ने अलग रखा: दोबारा लें, निष्पक्ष अवसर नहीं मिला ({why:code})",
  }, // NEW-HI

  AUDIT_REPLACES: {
    kind: "audit",
    en: "Attempt {n} replaces attempt {replaces} (retake: {why:code})",
    hi: "प्रयास {n} प्रयास {replaces} की जगह लेता है (दोबारा लिया: {why:code})",
  }, // NEW-HI

  ATTEMPT_RETAKEN: {
    kind: "reason",
    en: "Set aside: retake, not a fair opportunity ({why:code})",
    hi: "अलग रखा गया: दोबारा लें, निष्पक्ष अवसर नहीं मिला ({why:code})",
  }, // NEW-HI

  AUDIT_SUPERSEDED: {
    kind: "audit",
    en: "Reading {n} ({value} {unit}, {at}) was replaced by the later reading {by}",
    hi: "रीडिंग {n} ({value} {unit}, {at}) की जगह बाद की रीडिंग {by} ने ली",
  }, // NEW-HI

  ATTEMPT_SUPERSEDED: {
    kind: "reason",
    en: "Replaced by a later reading: the latest valid reading stands",
    hi: "बाद की रीडिंग ने जगह ली: नवीनतम मान्य रीडिंग ही मान्य है",
  }, // NEW-HI

  ATTEMPT_EARLIER: {
    kind: "reason",
    en: "From an earlier assessment: kept, not counted in this one",
    hi: "पहले के मूल्यांकन से: रखा गया, इसमें गिना नहीं गया",
  }, // NEW-HI

  ATTEMPT_NOT_COUNTED: {
    kind: "reason",
    en: "Not counted: only the first {permitted} attempts count",
    hi: "गिना नहीं गया: केवल पहले {permitted} प्रयास गिने जाते हैं",
  }, // NEW-HI

  RETAKE_PENDING: {
    kind: "reject",
    en: "Attempt {n} was set aside as a retake and no new attempt has been recorded yet",
    hi: "प्रयास {n} दोबारा लेने के लिए अलग रखा गया और नया प्रयास अभी दर्ज नहीं हुआ",
  }, // NEW-HI

  ATTEMPTS_LEGACY_RECOUNT: {
    kind: "reason",
    en: "Recounted from the first {permitted} of {recorded} recorded attempts (best was {was}, now {now}); an older version let more attempts count",
    hi: "दर्ज {recorded} प्रयासों में से पहले {permitted} से दोबारा गिना गया (पहले {was}, अब {now}); पुराने संस्करण में अधिक प्रयास गिने जाते थे",
  }, // NEW-HI

  REP_VALID: {
    kind: "audit",
    en: "Rep #{n}: valid · flat {flatDeg:0}° → curl {curlDeg:0}° (knee {kneeDeg:0}°)",
    hi: "रेप #{n}: मान्य · सीधा {flatDeg:0}° → कर्ल {curlDeg:0}° (घुटना {kneeDeg:0}°)",
  }, // NEW-HI

  REP_VALID_KNEE_OVER: {
    kind: "audit",
    en: "Rep #{n}: valid · flat {flatDeg:0}° → curl {curlDeg:0}° (knee {kneeDeg:0}°, over {limit}°)",
    hi: "रेप #{n}: मान्य · सीधा {flatDeg:0}° → कर्ल {curlDeg:0}° (घुटना {kneeDeg:0}°, {limit}° से अधिक)",
  }, // NEW-HI

  REP_FOUL: {
    kind: "audit",
    en: "Rep #{n}: foul (rule {rule}): {fouls:code: · }",
    hi: "रेप #{n}: फाउल (नियम {rule}): {fouls:code: · }",
  }, // NEW-HI

  REP_IN_PROGRESS: {
    kind: "audit",
    en: "Rep #{n}: not counted, still in progress when the time ended",
    hi: "रेप #{n}: गिना नहीं गया, समय खत्म होने पर चल रहा था",
  }, // NEW-HI

  FINISH_FROM_POSE: {
    kind: "audit",
    en: "Finish read from the torso midpoint with the pose AI ({poseFrames} pose frames; {deltaMs:0} ms from the motion estimate)",
    hi: "फ़िनिश पोज़ AI से धड़ के मध्य बिंदु से पढ़ा गया ({poseFrames} पोज़ फ़्रेम; गति के अनुमान से {deltaMs:0} ms का अंतर)",
  }, // NEW-HI
};
