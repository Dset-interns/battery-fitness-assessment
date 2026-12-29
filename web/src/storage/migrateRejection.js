// Old results: the sentence that said why it was rejected, turned into a code with numbers.
import { SITREACH_MIN_EXCURSION_CM } from "../scoring/bands.js";
import { CATALOGUE, reason } from "../scoring/reasons.js";
import { LEGACY_FLAT_HIP_MIN_DEG, LEGACY_FLAT_TORSO_MAX_DEG, LEGACY_TOP_TORSO_MIN_DEG } from "./migrateAudit.js";
import { g, num } from "./migrateMethod.js";

/** @typedef {import("../shared/types.js").ReasonItem} Item */

/**
 * Recognise an old rejection: the headline (`method`) and the guidance (the first audit detail), English or Hindi.
 * @param {string} head
 * @param {string} detail
 * @returns {Item|null}
 */
export function parseRejection(head, detail) {
  /** @type {Array<[RegExp, (m: RegExpMatchArray) => Item]>} */
  const table = [
    [/TOO CLOSE|कैमरे के बहुत पास/, () => reason("TOO_CLOSE")],
    [/TOO FAR|कैमरे से बहुत दूर/, () => reason("TOO_FAR")],
    [/no forward reach attempt|आगे झुकने का प्रयास नहीं/, () => reason("SITREACH_NO_REACH")],
    [/sitting still|स्थिर बैठे हैं/, () => reason("SITREACH_SITTING_STILL", { minCm: SITREACH_MIN_EXCURSION_CM })],
    [/Reach not held for 2 s|2 सेकंड नहीं रोका/, () => reason("SITREACH_HOLD_NOT_HELD")],
    [
      /^FOUL — knees bent \((\d+)°|^FOUL — knee lifted/,
      m => reason("SITREACH_KNEES", { kneeDeg: g(detail.match(/\((\d+)°/), 1) ?? g(m, 1) }),
    ],
    [/^फाउल: पहुँचते समय घुटने|^FOUL — knee/, () => reason("SITREACH_KNEES", { kneeDeg: g(detail.match(/\((\d+)°/), 1) })],
    [
      /One-handed|एक हाथ आगे/,
      () => reason("SITREACH_UNEVEN_REACH", { offsetCm: g(detail.match(/hand offset ([\d.]+) cm/), 1) }),
    ],
    [/^Start and finish lines not set|^शुरू और फ़िनिश रेखा तय नहीं/, () => reason("LINES_NOT_SET_SPRINT")],
    [/^Start and far lines not set|^शुरुआती और दूर की रेखा तय नहीं/, () => reason("LINES_NOT_SET_SHUTTLE")],
    [/^Throw line and marker not set|^थ्रो रेखा और मार्कर तय नहीं/, () => reason("LINES_NOT_SET_BALL")],
    [/^Start and finish line not set|^शुरुआती और फ़िनिश रेखा तय नहीं/, () => reason("LINES_NOT_SET_RUN")],
    [
      /^Recording too short|^रिकॉर्डिंग बहुत छोटी/,
      () =>
        reason(
          /finish line|फ़िनिश रेखा पार/.test(detail)
            ? "RECORDING_TOO_SHORT_SPRINT"
            : /fourth run|चौथी दौड़/.test(detail)
              ? "RECORDING_TOO_SHORT_SHUTTLE"
              : /ball has landed|गेंद के गिरने/.test(detail)
                ? "RECORDING_TOO_SHORT_BALL"
                : "RECORDING_TOO_SHORT_RUN",
        ),
    ],
    [/^Phone moved$|^फ़ोन हिला$/, () => reason("PHONE_NOT_STEADY")],
    [/^Phone or lighting changed|^फ़ोन या रोशनी बदली/, () => reason("SCENE_CHANGED")],
    [/^Start not detected|^शुरुआत नहीं मिली/, () => reason("NO_START")],
    [/^Finish line not crossed|^फ़िनिश रेखा पार नहीं हुई/, () => reason("NO_FINISH")],
    [
      /^Only (\d) of 4 lengths seen|^4 में से केवल (\d) चरण दिखे/,
      m => reason("SHUTTLE_TURNS", { lengths: num(m[1] ?? m[2]) }),
    ],
    [
      /^Time not realistic|^समय यथार्थ नहीं/,
      () => {
        const run = detail.match(/was (\d+):(\d\d)\b/) || detail.match(/(\d+):(\d\d) था/);
        if (run || /lap length|चक्कर की लंबाई/.test(detail))
          return reason("TIME_NOT_REALISTIC_RUN", {
            time: run ? 60 * /** @type {number} */ (num(run[1])) + /** @type {number} */ (num(run[2])) : null,
          });
        return reason("TIME_NOT_REALISTIC", {
          time:
            g(detail.match(/was ([\d.]+) s|मापा गया समय ([\d.]+) s/), 1) ??
            g(detail.match(/मापा गया समय ([\d.]+) s/), 1),
          lineM: /10 m apart|10 मीटर/.test(detail) ? 10 : 30,
        });
      },
    ],
    [/^Ball not seen in flight|^उड़ान में गेंद नहीं दिखी/, () => reason("BALL_NOT_SEEN")],
    [/^Landing not seen|^गिरने की जगह नहीं दिखी/, () => reason("BALL_NO_LANDING")],
    [
      /^Distance not realistic|^दूरी यथार्थ नहीं/,
      () =>
        reason("BALL_DISTANCE_NOT_REALISTIC", {
          m:
            g(detail.match(/read was ([\d.]+) m|पढ़ी गई दूरी ([\d.]+) m/), 1) ??
            g(detail.match(/पढ़ी गई दूरी ([\d.]+) m/), 1),
        }),
    ],
    [/^(\d+) of (\d+) laps seen/, m => reason("RUN_LAPS_SEEN", { seen: num(m[1]), laps: num(m[2]) })],
    [/^(\d+) में से (\d+) चक्कर दिखे/, m => reason("RUN_LAPS_SEEN", { seen: num(m[2]), laps: num(m[1]) })],
    [/the phone moved|फ़ोन हिला$/, () => reason("VJ_PHONE_MOVED")],
    [/moved toward or away from the camera|कैमरे की ओर या दूर गए/, () => reason("VJ_MOVED_TOWARD_CAMERA")],
    [/no jump take-off seen|कूदने की शुरुआत नहीं दिखी/, () => reason("VJ_NO_TAKEOFF")],
    [/Horizontal run-up|दौड़कर या आगे कूदना/, () => reason("VJ_RUNUP")],
    [/Standing reach not recorded|स्टैंडिंग रीच दर्ज नहीं/, () => reason("VJ_NO_STANDING_REACH")],
    [/^Fingertip not visible|^कूद के शिखर पर उँगली/, () => reason("VJ_TIP_NOT_VISIBLE")],
    [/^Jump reach not above|^जंप रीच स्टैंडिंग रीच से ऊपर नहीं/, () => reason("VJ_REACH_NOT_ABOVE")],
    [/^No vertical jump detected|^कोई वर्टिकल जंप नहीं/, () => reason("VJ_NO_JUMP")],
    [/No horizontal jump \(([\d.]+) cm|आगे की ओर कूद नहीं मिली/, m => reason("BJ_NO_HORIZONTAL", { cm: g(m, 1) })],
    [/Preliminary walk-up before takeoff \((\d+) cm\)|कूदने से पहले आगे चलना/, m => reason("BJ_WALKUP", { cm: g(m, 1) })],
    [
      /Walking \/ Single-foot step|चलना या एक पैर से कूदना/,
      () =>
        reason("BJ_TWO_FOOT", {
          sepCm: g(detail.match(/separation (\d+) cm/), 1),
          liftCm: g(detail.match(/vertical lift ([\d.]+) cm/), 1),
        }),
    ],
    [
      /Stepped\/fell backward after landing \(-(\d+) cm\)|उतरने के बाद पीछे कदम/,
      m => reason("BJ_STEPPED_BACK", { cm: g(m, 1) }),
    ],
    [/^Age needed|^आयु चाहिए/, () => reason("SITUP_AGE_NEEDED")],
    [/^No usable frames after 'go'|^'शुरू' के बाद कोई मान्य फ्रेम नहीं/, () => reason("SITUP_NO_FRAMES")],
    [
      /never lay flat on the back \(lowest torso (\d+)°|पीठ के बल सीधा नहीं लेटे \(न्यूनतम धड़ (\d+)°/,
      m =>
        reason("SITUP_NEVER_FLAT", {
          minTorso: num(m[1] ?? m[2]),
          maxFlat: LEGACY_FLAT_TORSO_MAX_DEG,
          minHip: LEGACY_FLAT_HIP_MIN_DEG,
        }),
    ],
    [
      /^No sit-up curl cycle \(torso (\d+)° range\)|^सिट-अप गति नहीं मिली/,
      m =>
        reason("SITUP_NO_CYCLE", {
          range: g(m, 1),
          maxFlat: LEGACY_FLAT_TORSO_MAX_DEG,
          minTop: LEGACY_TOP_TORSO_MIN_DEG,
        }),
    ],
    [
      /^REJECTED — 0\/(\d+) valid reps|^अस्वीकृत — 0\/(\d+) मान्य सिट-अप/,
      m => reason("SITUP_ALL_FOULED", { reps: num(m[1]) }),
    ],
  ];
  for (const [re, build] of table) {
    const m = head.match(re);
    if (m) return build(m);
  }
  return null;
}

/**
 * The gate sentences as older versions wrote them (before the plain wording of 23 Dec 2026), so old records are
 * still read.
 */
const OLD_GATE_TEXT = /** @type {Record<string, [string, string]>} */ ({
  GATE_A4_MARKER: [
    "Stick the printed A4 marker flat on the wall beside the athlete and keep its whole black frame in view.",
    "छपा A4 मार्कर एथलीट के बगल में दीवार पर सपाट लगाएँ और उसका पूरा काला फ्रेम दिखाएँ।",
  ],
  GATE_STEP_INTO_VIEW_BODY: [
    "Whole body (top of head to heels) must be inside the frame (or upload/mark a wall height reference).",
    "सिर से एड़ी तक पूरा शरीर फ्रेम में रखें (या दीवार के निशान की फोटो अपलोड करें)।",
  ],
  GATE_FACE_CAMERA: ["Stand facing the camera with shoulders square.", "कैमरे की ओर सीधा मुँह करके खड़े हों।"],
  GATE_NOT_UPRIGHT: [
    "Stand tall: heels against the wall, knees straight (≥155°).",
    "दीवार से एड़ी सटाकर, घुटने सीधे रखकर खड़े हों।",
  ],
  GATE_HEAD_CUT_OFF: [
    "🚫 Top of head touches the frame edge (tilt camera up slightly or step back.",
    "🚫 सिर फ्रेम के किनारे पर है) कैमरा थोड़ा ऊपर करें या पीछे हटें।",
  ],
  GATE_HOLD_STILL: [
    "⏸ Timer paused while you walk (stand completely still against the wall.",
    "⏸ चलते समय टाइमर रुका है) दीवार से सटकर बिल्कुल स्थिर खड़े हों।",
  ],
  GATE_FEET_BLOCKED: [
    "🚫 A table/object is hiding your feet! Either keep a 150 cm sticky note on the wall, or place the phone where your heels are visible.",
    "🚫 मेज़ आपके पैरों को ढक रही है! या तो दीवार पर 150 सेमी का स्टिकी नोट लगाएँ, या फ़ोन ऐसी जगह रखें जहाँ एड़ी साफ़ दिखे।",
  ],
  GATE_FEET_CUT_OFF: [
    "🚫 Feet touch the bottom edge (step back until heels are inside the Green Zone.",
    "🚫 पैर नीचे किनारे पर हैं) पीछे हटें जब तक एड़ी हरे ज़ोन में न आ जाए।",
  ],
  GATE_LEANING: ["🚫 Stand straight and vertical with weight evenly on both feet.", "🚫 बिल्कुल सीधे खड़े हों।"],
  GATE_NO_PERSON: [
    "Step into the frame (or point at your 150 cm yellow sticky note).",
    "फ्रेम में आएँ (या 150 सेमी पीले स्टिकी नोट की ओर कैमरा करें)।",
  ],
});

/**
 * A posture-gate guidance sentence of an older version, matched against the catalogue's GATE_ entries as
 * written (English or Hindi).
 * @param {string} detail
 * @returns {Item|null}
 */
export function gateFromText(detail) {
  for (const [code, e] of Object.entries(CATALOGUE)) {
    if (!code.startsWith("GATE_") || /\{\w+/.test(e.en)) continue;
    if (detail === e.en || detail === e.hi) return reason(code);
  }
  for (const [code, [en, hi]] of Object.entries(OLD_GATE_TEXT)) if (detail === en || detail === hi) return reason(code);
  return null;
}
