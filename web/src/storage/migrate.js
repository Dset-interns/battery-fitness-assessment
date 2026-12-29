// Stored results, schema 1 to schema 2 (KI-007).
//
// Schema 1 stored the words: `method` was a sentence (in the language of the screen it was made on) and every
// audit line had a `label` and a `detail` sentence. Schema 2 stores codes and numbers (core/reasons.js) and makes
// the words when they are shown. `migrateResult` turns an old record into the new shape by reading the sentences
// the earlier versions wrote (English, and for the rejections and the sit-up lines Hindi too).
//
// Rules:
// - a part of the old text that is recognised becomes a code with its numbers;
// - a part that is not recognised is kept as it was under `legacy: { method, audit }`, the method then reads
// LEGACY_TEXT, and a result that
// is amber or red and has no reason found gets the reason LEGACY_TEXT. Nothing is lost, and nothing is guessed: a
// reason is only made from
// a number or a sentence the old record really holds;
// - the caps (Short clip, Reduced accuracy, Video quality) that were appended to `method` become reasons;
// - a record that is already schema 2 comes back as it is (the same object).
//
// Pure: no DOM, no clock. Never changes its argument.
import {
  GREEN_FRAME_MS,
  GREEN_MAX_GAPS,
  GREEN_MIN_START_RATIO,
  HEIGHT_GREEN_SPREAD_CM_LEGACY,
  HEIGHT_VALID_SPREAD_CM,
  SITREACH_MIN_EXCURSION_CM,
} from "../scoring/bands.js";
import { CATALOGUE, foulCode, reason, rejectKindOf } from "../scoring/reasons.js";
import { KNEE_AMBER_DEG } from "../tests/sit-ups/counter.js";
/** @typedef {import("../shared/types.js").ReasonItem} Item */
/** @typedef {import("../shared/types.js").AuditLine} AuditLine */

// The sit-up limits that were in force when the OLD (schema 1) records were made. A record keeps the numbers it
// was scored with: moving the live thresholds (job situps, STEP2: flat 28 to 20 degrees) must not rewrite what an
// old rejection said. Never follow the live constants here.
const LEGACY_FLAT_TORSO_MAX_DEG = 28;
const LEGACY_FLAT_HIP_MIN_DEG = 104;
const LEGACY_TOP_TORSO_MIN_DEG = 46;

/** The version of the stored result shape. 1: display text in `method` and `audit`. 2: codes and numbers. */
export const RESULT_SCHEMA = 2;

/** @param {unknown} v @returns {number|null} */
const num = v => {
  const n = parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
};

/** @param {RegExpMatchArray|null} m @param {number} i @returns {number|null} */
const g = (m, i) => (m && m[i] !== undefined ? num(m[i]) : null);

/**
 * Is this record already in the structured shape?
 * @param {any} r
 * @returns {boolean}
 */
export function isStructured(r) {
  return (
    !!r &&
    typeof r === "object" &&
    Array.isArray(r.reasons) &&
    (r.method === null || (typeof r.method === "object" && r.method !== undefined)) &&
    Array.isArray(r.audit)
  );
}

// ---- Old sentences that are recognised ----

/**
 * The old text of the sit-up foul rules, English and Hindi, and the label each stands for.
 * @type {Array<[string, string, string]>}
 */
const RULE_TEXT = [
  ["2a", "Rule 2a: hands unclasped from neck/head", "नियम 2a: हाथ गर्दन/सिर से हटे"],
  [
    "2b-pushoff",
    "Rule 2b: pushed off the floor with the elbow during the rise",
    "नियम 2b: उठते समय कोहनी से ज़मीन को धक्का दिया",
  ],
  ["2b-partial", "Rule 2b: partial curl", "नियम 2b: अधूरा कर्ल"],
  ["2b-knees", "Rule 2b: elbows did not reach the knees", "नियम 2b: कोहनी घुटनों तक नहीं पहुँची"],
  ["2c", "Rule 2c: elbows did not return flat to the floor", "नियम 2c: कोहनी ज़मीन पर सीधी वापस नहीं आई"],
];

/**
 * Why the torso was not read at the finish: the old sentences, in the order of FINISH_REASONS.
 * @type {Array<[string, string]>}
 */
const FINISH_TEXT = [
  [
    "FINISH_WHY_NO_POSE",
    "the pose AI was not read near the line (it may still have been loading, or the athlete was too small or hidden)",
  ],
  ["FINISH_WHY_TOO_FEW", "fewer than two usable pose frames near the line"],
  ["FINISH_WHY_NO_CROSSING", "the torso was not seen on both sides of the line"],
  ["FINISH_WHY_GAP", "the pose frames around the crossing were too far apart"],
  [
    "FINISH_WHY_DISAGREE",
    "the pose and the motion disagreed by more than half a second (the wrong person may have been followed)",
  ],
  ["FINISH_WHY_UNKNOWN", "the pose AI could not be read"],
];

/** @param {string} tol the old tolerance wording of the height method @returns {string|null} */
const heightMethodCode = tol =>
  /^A4 marker/.test(tol)
    ? "METHOD_HEIGHT_A4"
    : /^wall/.test(tol)
      ? "METHOD_HEIGHT_WALL"
      : /^tape/.test(tol)
        ? "METHOD_HEIGHT_TAPE"
        : /^assumes camera/.test(tol)
          ? "METHOD_HEIGHT_DISTANCE"
          : null;

/**
 * The caps that were written after the method (" · Short clip: ...", " · Reduced accuracy: ...", " · Video
 * quality: ...").
 * @param {string} text
 * @returns {{base: string, reasons: Item[], unknown: string}} unknown: a cap text that was not recognised
 */
function splitCaps(text) {
  const at = text.search(/ · (Short clip|Reduced accuracy|Video quality): /);
  if (at < 0) return { base: text, reasons: [], unknown: "" };
  const base = text.slice(0, at);
  const rest = text.slice(at);
  const reasons = /** @type {Item[]} */ ([]);
  let unknown = rest;
  const clip = rest.match(/Short clip: (\d+) s recorded, under the (\d+) s minimum, so the result is capped at amber/);
  if (clip) {
    reasons.push(reason("SHORT_CLIP", { seconds: num(clip[1]), minSec: num(clip[2]) }));
    unknown = unknown.replace(clip[0], "");
  }
  const acc = rest.match(/Reduced accuracy: (.*?), so the result is capped at amber/);
  if (acc) {
    for (const part of acc[1].split("; ")) {
      const fr = part.match(/^frame rate (\d+) fps is under the (\d+) fps this test needs for a green result$/);
      if (fr) reasons.push(reason("FRAME_RATE_LOW", { fps: num(fr[1]), need: num(fr[2]) }));
      else if (part === "this phone ran the pose model on the CPU, which is too slow to follow a jump closely")
        reasons.push(reason("POSE_ON_CPU"));
      else return { base, reasons, unknown: rest };
    }
    unknown = unknown.replace(acc[0], "");
  }
  const vq = rest.match(
    /Video quality: the camera gave (\S+)x(\S+) at (an unknown rate of|[\d.]+) fps, below (\d+)x(\d+) at (\d+) fps, so the result is capped at amber/,
  );
  if (vq) {
    reasons.push(
      reason("VIDEO_BELOW_REQUIRED", {
        w: vq[1] === "?" ? null : num(vq[1]),
        h: vq[2] === "?" ? null : num(vq[2]),
        fps: /^an/.test(vq[3]) ? null : num(vq[3]),
        reqW: num(vq[4]),
        reqH: num(vq[5]),
        reqFps: num(vq[6]),
      }),
    );
    unknown = unknown.replace(vq[0], "");
  }
  return { base, reasons, unknown: unknown.replace(/ · /g, "").trim() ? rest : "" };
}

/** Hand-held note after a time method. @param {string} tail @returns {{reasons: Item[], left: string}} */
function handTail(tail) {
  const m = tail.match(
    / · hand-held: the camera moved ([\d.]+)% of the frame, so the time can be off by a few tenths of a second/,
  );
  return m
    ? { reasons: [reason("HAND_HELD", { camPct: num(m[1]) })], left: tail.replace(m[0], "") }
    : { reasons: [], left: tail };
}

/**
 * The method sentence of an old valid result as a method code, the reasons its text carries, and whether it was
 * recognised.
 * @param {string} base the method without the caps
 * @param {boolean} amber
 * @param {{detail: (label: RegExp) => string}} audit looks up an old audit line's detail
 * @returns {{method: Item, reasons: Item[]}|null}
 */
function parseMethod(base, amber, audit) {
  let m;
  if ((m = base.match(/^Height: ([\d.]+) cm \((.+?)\) · Dist ([\d.]+) m · (\d+) frames median$/))) {
    const code = heightMethodCode(m[2]);
    if (!code) return null;
    const reasons = /** @type {Item[]} */ ([]);
    if (code === "METHOD_HEIGHT_DISTANCE") reasons.push(reason("HEIGHT_NO_REFERENCE"));
    const d = audit.detail(/^Standing Height$/);
    const sp = d.match(/ spread ([\d.]+) cm/);
    if (sp && num(sp[1]) !== null && /** @type {number} */ (num(sp[1])) > HEIGHT_GREEN_SPREAD_CM_LEGACY)
      // the limit the old build used, not today's
      reasons.push(reason("HEIGHT_SPREAD", { spread: num(sp[1]), maxCm: HEIGHT_GREEN_SPREAD_CM_LEGACY }));
    if (/posture not verified/.test(d)) reasons.push(reason("HEIGHT_POSTURE_UNVERIFIED"));
    return { method: reason(code, { h: num(m[1]), distM: num(m[3]), frames: num(m[4]) }), reasons };
  }
  if (
    (m = base.match(
      /^(Rung 1\/2 Ruler|Rung 3 Segment Scale) · Held reach ([\d.]+) cm \(tape reading, 23 cm = heel line\)$/,
    ))
  ) {
    return {
      method: reason(m[1] === "Rung 1/2 Ruler" ? "METHOD_SIT_REACH_RULER" : "METHOD_SIT_REACH_SEGMENT", {
        score: num(m[2]),
      }),
      reasons: m[1] === "Rung 3 Segment Scale" ? [reason("SITREACH_NO_REFERENCE")] : [],
    };
  }
  if (
    (m = base.match(
      /^AI motion timing · first movement → (torso at the finish line|motion centre at the finish line \(torso not read\)) · (\d+) ms per frame(.*)$/,
    ))
  ) {
    const hand = handTail(m[3]);
    if (hand.left) return null;
    const torso = m[1].startsWith("torso");
    const frameMs = num(m[2]);
    const reasons = /** @type {Item[]} */ ([]);
    if (!torso) reasons.push(finishReasonFromAudit(audit.detail(/^Finish$/)));
    if (frameMs !== null && frameMs > GREEN_FRAME_MS)
      reasons.push(reason("FRAME_TIME_HIGH", { frameMs, maxMs: GREEN_FRAME_MS }));
    const t = audit.detail(/^Timing$/).match(/ · (\d+) tracking gaps · start signal ([\d.]+)× noise/);
    if (t && /** @type {number} */ (num(t[1])) > GREEN_MAX_GAPS)
      reasons.push(reason("TRACKING_GAPS", { gaps: num(t[1]), maxGaps: GREEN_MAX_GAPS }));
    if (t && /** @type {number} */ (num(t[2])) < GREEN_MIN_START_RATIO)
      reasons.push(reason("START_SIGNAL_WEAK", { ratio: num(t[2]), minRatio: GREEN_MIN_START_RATIO }));
    return {
      method: reason(torso ? "METHOD_SPRINT_TORSO" : "METHOD_SPRINT_MOTION", { frameMs }),
      reasons: reasons.concat(hand.reasons),
    };
  }
  if (
    (m = base.match(
      /^AI motion timing · first movement → (torso|motion centre) over the start line after 4 lengths · (\d+) ms per frame(.*)$/,
    ))
  ) {
    const hand = handTail(m[3]);
    if (hand.left) return null;
    const torso = m[1] === "torso";
    const reasons = [reason("SHUTTLE_LINES_UNVERIFIED")];
    if (!torso) reasons.push(finishReasonFromAudit(audit.detail(/^Finish$/)));
    return {
      method: reason(torso ? "METHOD_SHUTTLE_TORSO" : "METHOD_SHUTTLE_MOTION", { frameMs: num(m[2]) }),
      reasons: reasons.concat(hand.reasons),
    };
  }
  if (
    (m = base.match(
      /^AI ball tracking · first ground contact ([\d.]+) m from the line · scale from the marker at ([\d.]+) m(.*)$/,
    ))
  ) {
    const hand = handTail(m[3]);
    if (hand.left) return null;
    const d = audit.detail(/^Landing$/);
    const reasons = /** @type {Item[]} */ ([]);
    if (/beyond the marker/.test(d)) reasons.push(reason("BALL_BEYOND_MARKER"));
    if (/sparse tracking/.test(d)) reasons.push(reason("BALL_SPARSE_TRACKING"));
    return { method: reason("METHOD_BALL", { m: num(m[1]), refM: num(m[2]) }), reasons: reasons.concat(hand.reasons) };
  }
  if (
    (m = base.match(
      /^AI lap timing · (\d+) crossings of the line over 800 m \((\d+) m laps\) · (\d+) ms per frame(.*)$/,
    ))
  ) {
    const hand = handTail(m[4]);
    if (hand.left) return null;
    const frameMs = num(m[3]);
    const reasons = /** @type {Item[]} */ ([]);
    if (frameMs !== null && frameMs > GREEN_FRAME_MS)
      reasons.push(reason("FRAME_TIME_HIGH", { frameMs, maxMs: GREEN_FRAME_MS }));
    const t = audit.detail(/^Timing$/).match(/start signal ([\d.]+)× noise/);
    if (t && /** @type {number} */ (num(t[1])) < GREEN_MIN_START_RATIO)
      reasons.push(reason("START_SIGNAL_WEAK", { ratio: num(t[1]), minRatio: GREEN_MIN_START_RATIO }));
    return {
      method: reason("METHOD_ENDURANCE", { laps: num(m[1]), lapM: num(m[2]), frameMs }),
      reasons: reasons.concat(hand.reasons),
    };
  }
  if (
    (m = base.match(
      /^AI Reach Jump · jump reach − standing reach ([\d.]+) cm · Ankle lift ([\d.]+) cm · Flight (\d+) ms(.*)$/,
    ))
  ) {
    let tail = m[4];
    const reasons = /** @type {Item[]} */ ([]);
    if (tail.includes(" · fingertip and ankle readings differ, check the recording")) {
      reasons.push(reason("CROSS_CHECK_DISAGREE"));
      tail = tail.replace(" · fingertip and ankle readings differ, check the recording", "");
    }
    const so = tail.match(/ · not side-on to the wall \((\d+)% of frames\): stand side-on/);
    if (so) {
      reasons.push(reason("NOT_SIDE_ON", { share: /** @type {number} */ (num(so[1])) / 100 }));
      tail = tail.replace(so[0], "");
    }
    if (tail) return null;
    return { method: reason("METHOD_VJUMP", { jumpCm: num(m[1]), ankleCm: num(m[2]), flightMs: num(m[3]) }), reasons };
  }
  if (
    (m = base.match(
      /^AI Broad Jump \(Toe-to-Heel\) · ([\d.]+) cm · Two-foot lift \+([\d.]+) cm · Knee (\d+)°(?: · (scale from Height ([\d.]+) cm \(Test 1\)|scale from age-table height (\d+) cm \(Height not measured yet\)))?$/,
    ))
  ) {
    const reasons = /** @type {Item[]} */ ([]);
    if (m[5]) reasons.push(reason("NO_TAPE_REFERENCE", { cm: num(m[5]) }));
    else if (m[6]) reasons.push(reason("NO_TAPE_REFERENCE_AGE", { cm: num(m[6]) }));
    if (/disagree with body travel/.test(audit.detail(/^Standing Broad Jump$/)))
      reasons.push(reason("TRAVEL_DISAGREE"));
    return { method: reason("METHOD_BJUMP", { jumpCm: num(m[1]), liftCm: num(m[2]), kneeDeg: num(m[3]) }), reasons };
  }
  if ((m = base.match(/^AI State Machine \((\d+)s window\) · (\d+)\/(\d+) valid reps · (?:Knees|घुटने) (–|\d+)°(.*)$/))) {
    const kneeDeg = m[4] === "–" ? null : num(m[4]);
    const reasons = /** @type {Item[]} */ ([]);
    if (/over 90°|90° से अधिक/.test(m[5])) reasons.push(reason("KNEE_OVER", { kneeDeg, limit: KNEE_AMBER_DEG }));
    return {
      method: reason("METHOD_SITUPS", { windowSec: num(m[1]), counted: num(m[2]), reps: num(m[3]), kneeDeg }),
      reasons,
    };
  }
  if (base === "Assessor Protocol Entry") return { method: reason("METHOD_MANUAL_ENTRY"), reasons: [] };
  if (base === "Rung 5 Manual Override")
    return { method: reason("METHOD_MANUAL_OVERRIDE"), reasons: amber ? [reason("MANUAL_OVERRIDE")] : [] };
  void amber;
  return null;
}

/** @param {string} detail the old "Finish" audit detail @returns {Item} */
function finishReasonFromAudit(detail) {
  const m = detail.match(/because (.*); capped at amber/);
  const hit = m && FINISH_TEXT.find(([, text]) => text === m[1]);
  return reason("FINISH_FROM_MOTION_CENTRE", { why: hit ? hit[0] : "FINISH_WHY_UNKNOWN" });
}

/**
 * Recognise an old rejection: the headline (`method`) and the guidance (the first audit detail), English or Hindi.
 * @param {string} head
 * @param {string} detail
 * @returns {Item|null}
 */
function parseRejection(head, detail) {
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
function gateFromText(detail) {
  for (const [code, e] of Object.entries(CATALOGUE)) {
    if (!code.startsWith("GATE_") || /\{\w+/.test(e.en)) continue;
    if (detail === e.en || detail === e.hi) return reason(code);
  }
  for (const [code, [en, hi]] of Object.entries(OLD_GATE_TEXT)) if (detail === en || detail === hi) return reason(code);
  return null;
}

/**
 * One old audit line as a code line, or null when it is not recognised.
 * @param {{label?: unknown, detail?: unknown, valid?: unknown}} a
 * @returns {AuditLine|AuditLine[]|"drop"|null}  an array when one old line held several things
 */
function parseAuditLine(a) {
  const label = String(a.label ?? "");
  const detail = String(a.detail ?? "");
  const valid = a.valid == null ? null : !!a.valid;
  let m;
  // these became reasons, read from the method
  if (["Short clip", "Phone limits", "Video quality"].includes(label)) return "drop";
  if ((m = label.match(/^Rep #(\d+)$/))) {
    const n = num(m[1]);
    if ((m = detail.match(/^✅ Valid rep · Flat (\d+)° → Curl (\d+)° \(Knee (\d+)°(⚠| ✓|✓)\)$/)))
      return {
        code: m[4] === "⚠" ? "REP_VALID_KNEE_OVER" : "REP_VALID",
        params: { n, flatDeg: num(m[1]), curlDeg: num(m[2]), kneeDeg: num(m[3]), limit: KNEE_AMBER_DEG },
        valid,
      };
    if (/^Not counted: still in progress/.test(detail)) return { code: "REP_IN_PROGRESS", params: { n }, valid };
    if ((m = detail.match(/^🚫 FOUL — (.*)$/))) {
      const labels = m[1].split(" · ").map(p => RULE_TEXT.find(r => r[1] === p || r[2] === p)?.[0]);
      if (labels.length && labels.every(Boolean)) {
        const ls = /** @type {string[]} */ (labels);
        return {
          code: "REP_FOUL",
          params: { n, rule: ls[0].slice(0, 2), fouls: ls.map(foulCode) },
          valid,
          rule: ls[0].slice(0, 2),
        };
      }
    }
    return null;
  }
  if (
    label === "Standing Height" &&
    (m = detail.match(
      /^Height: ([\d.]+) cm \(.+?\) · Dist ([\d.]+) m · Body (\d+) px × ([\d.]+) cm\/px · vertex: (\S+?)(?: · scale: (.+?))?(?: · off-wall (-?\d+) cm \(corrected\))? · spread ([\d.]+) cm( · ⚠ posture not verified \(legs not in view\))? · build (.+)$/,
    ))
  ) {
    // One old line held four things; the new scorer writes them as separate lines, so each that is present becomes
    // its own line (nothing is dropped).
    /** @type {AuditLine[]} */
    const lines = [
      {
        code: "AUDIT_HEIGHT",
        params: {
          h: num(m[1]),
          distM: num(m[2]),
          bodyPx: num(m[3]),
          cmPerPx: num(m[4]),
          vertex: m[5],
          spread: num(m[8]),
          build: m[10],
        },
        valid,
      },
    ];
    if (m[6] !== undefined) lines.push({ code: "AUDIT_HEIGHT_SCALE", params: { scale: m[6] }, valid });
    if (m[7] !== undefined) lines.push({ code: "AUDIT_HEIGHT_OFF_WALL", params: { cm: num(m[7]) }, valid });
    if (m[9] !== undefined) lines.push({ code: "AUDIT_HEIGHT_POSTURE_UNVERIFIED", valid: false });
    return lines;
  }
  if (
    label === "Peak Held Reach" &&
    (m = detail.match(
      /^([\d.]+) cm \(tape reading, 23 cm = heel line\) · Excursion ([\d.]+) cm · Hold ([\d.]+)s · Knee ≥(\d+)° PASS$/,
    ))
  ) {
    return {
      code: "AUDIT_SITREACH",
      params: { score: num(m[1]), excursion: num(m[2]), holdSec: num(m[3]), kneeDeg: num(m[4]) },
      valid,
    };
  }
  if (label === "Timing") {
    if (
      (m = detail.match(
        /^([\d.]+) s · (\d+) frames · (\d+) tracking gaps · start signal ([\d.]+)× noise(?: · hand-held.*)?$/,
      ))
    )
      return {
        code: "AUDIT_TIMING_SPRINT",
        params: { time: num(m[1]), frames: num(m[2]), gaps: num(m[3]), ratio: num(m[4]) },
        valid,
      };
    if ((m = detail.match(/^Total ([\d.]+) s · legs ([\d. +]+) s · start signal ([\d.]+)× noise$/)))
      return {
        code: "AUDIT_TIMING_SHUTTLE",
        params: { time: num(m[1]), legs: m[2].split(" + ").map(num), ratio: num(m[3]) },
        valid,
      };
    if ((m = detail.match(/^(\d+):(\d\d) · laps ([\d: ·]+) · start signal ([\d.]+)× noise$/))) {
      const sec = (/** @type {string} */ s) => {
        const p = s.trim().split(":");
        return 60 * Number(p[0]) + Number(p[1]);
      };
      return {
        code: "AUDIT_TIMING_RUN",
        params: { time: sec(`${m[1]}:${m[2]}`), lapTimes: m[3].split("·").map(sec), ratio: num(m[4]) },
        valid,
      };
    }
    return null;
  }
  if (label === "Finish") {
    if (
      (m = detail.match(
        /^finish read from the torso midpoint with the pose AI \((\d+) pose frames; (-?\d+) ms from the motion estimate\)$/,
      ))
    )
      return { code: "FINISH_FROM_POSE", params: { poseFrames: num(m[1]), deltaMs: num(m[2]) }, valid };
    if (/^finish read from the motion centre, not the torso, because /.test(detail)) {
      const r = finishReasonFromAudit(detail);
      return { code: r.code, params: r.params, valid };
    }
    return null;
  }
  if (label === "Landing" && (m = detail.match(/^([\d.]+) m · (\d+) tracked points in flight/)))
    return { code: "AUDIT_LANDING", params: { m: num(m[1]), airPoints: num(m[2]) }, valid };
  if ((m = label.match(/^Jump #(\d+)$/))) {
    const d = detail.match(
      /^([\d.]+) cm \(Ankles \+(-?[\d.]+) cm · Hips \+(-?[\d.]+) cm · Shoulders \+(-?[\d.]+) cm · Airborne (\d+) ms\)$/,
    );
    return d
      ? {
          code: "AUDIT_JUMP",
          params: {
            n: num(m[1]),
            jumpCm: num(d[1]),
            ankleCm: num(d[2]),
            hipCm: num(d[3]),
            shCm: num(d[4]),
            flightMs: num(d[5]),
          },
          valid,
        }
      : null;
  }
  if (
    label === "Standing Broad Jump" &&
    (m = detail.match(
      /^✅ Valid Two-Foot Jump: ([\d.]+) cm \(Toe→Heel (-?[\d.]+) cm · CoM ΔX (-?[\d.]+) cm · Lift \+([\d.]+) cm · Landing spread (-?[\d.]+) cm ✓\)/,
    ))
  ) {
    return {
      code: "AUDIT_BJUMP",
      params: { jumpCm: num(m[1]), toeHeelCm: num(m[2]), travelCm: num(m[3]), liftCm: num(m[4]), spreadCm: num(m[5]) },
      valid,
    };
  }
  if (label === "Manual" && (m = detail.match(/^Assessor entered ([\d.]+) (\S+)$/)))
    return { code: "AUDIT_MANUAL", params: { value: num(m[1]), unit: m[2] }, valid };
  return null;
}

/** The audit lines that only repeated a rejection's headline. */
const MIRROR_LABELS = ["Rejected", "No valid reps", "Age needed"];

/**
 * Turn one stored result (or attempt) of schema 1 into schema 2.
 * @param {any} old
 * @returns {any}
 */
export function migrateResult(old) {
  if (!old || typeof old !== "object" || isStructured(old)) return old;
  const oldMethod = typeof old.method === "string" ? old.method : "";
  const oldAudit = /** @type {any[]} */ (Array.isArray(old.audit) ? old.audit : []);
  const valid = !!(old.valid && old.value !== null && old.value !== undefined);
  const green = old.confidence === "GREEN";
  const amber = old.confidence === "AMBER";
  /** @type {Item[]} */ let reasons = [];
  /** @type {Item|null} */ let method = null;
  /** @type {AuditLine[]} */ const audit = [];
  /** @type {any[]} */ const unparsedAudit = [];
  let unparsedMethod = "";
  /** @type {"foul"|"nothing"|undefined} */ let rejectKind = old.rejectKind;

  /** Read every old audit line that is not a rejection's mirror. */
  const readAudit = () => {
    for (const a of oldAudit) {
      if (MIRROR_LABELS.includes(String(a.label ?? ""))) continue;
      const p = parseAuditLine(a);
      if (p === "drop") continue;
      if (Array.isArray(p)) audit.push(...p);
      else if (p) audit.push(p);
      else unparsedAudit.push(a);
    }
  };

  if (!valid) {
    // A rejection: the headline is the method, the guidance the first audit line (or, for sit-ups with reps, the
    // rep list).
    const detail = String((oldAudit[0] || {}).detail ?? "");
    /** @type {Item|null} */
    let why = null;
    if (/^Height: /.test(oldMethod)) {
      const sp = detailOf(oldAudit, /^Standing Height$/).match(/ spread ([\d.]+) cm/);
      why = reason("HEIGHT_UNSTEADY", { spread: sp ? num(sp[1]) : null, maxCm: HEIGHT_VALID_SPREAD_CM });
    }
    why = why || parseRejection(oldMethod, detail) || gateFromText(detail);
    if (why) {
      reasons = [why];
      rejectKind = rejectKind || rejectKindOf(why.code);
      readAudit();
      if (!audit.length) audit.push({ ...why, valid: false });
    } else {
      reasons = [reason("LEGACY_TEXT")];
      if (oldMethod) unparsedMethod = oldMethod;
      unparsedAudit.push(...oldAudit);
    }
  } else {
    const caps = splitCaps(oldMethod);
    const parsed = parseMethod(caps.base, amber, { detail: re => detailOf(oldAudit, re) });
    if (parsed) {
      method = parsed.method;
      reasons = parsed.reasons.concat(caps.reasons);
    } else {
      method = reason("LEGACY_TEXT");
      reasons = caps.reasons;
      unparsedMethod = oldMethod;
    }
    if (caps.unknown) unparsedMethod = oldMethod;
    readAudit();
  }
  // An amber result with no reason we could read keeps the old text and says so, rather than a reason made up now.
  if (!reasons.length && !green) reasons = [reason("LEGACY_TEXT")];
  const { method: _m, audit: _a, ...rest } = old;
  void _m;
  void _a;
  /** @type {any} */
  const out = { ...rest, reasons, method, audit };
  if (!valid && rejectKind) out.rejectKind = rejectKind;
  if (unparsedMethod || unparsedAudit.length)
    out.legacy = {
      ...(unparsedMethod ? { method: unparsedMethod } : {}),
      ...(unparsedAudit.length ? { audit: unparsedAudit } : {}),
    };
  return out;
}

/**
 * The detail of the first old audit line whose label matches.
 * @param {any[]} lines
 * @param {RegExp} re
 * @returns {string}
 */
function detailOf(lines, re) {
  return String((lines.find(x => re.test(String(x.label ?? ""))) || {}).detail ?? "");
}

/**
 * @param {unknown} x
 * @returns {boolean} an entry that can hold an old audit line (a null in the list holds nothing and is not
 *   kept)
 */
const isRecord = x => !!x && typeof x === "object";

/**
 * The record of a result the migration could not read: kept as it was, in the schema 2 shape the screens
 * expect, with its old words under `legacy` and the reason LEGACY_TEXT when it is not green. Never throws.
 * @param {any} old
 * @returns {any}
 */
function keepAsLegacy(old) {
  if (!old || typeof old !== "object" || Array.isArray(old)) return old;
  try {
    const valid = !!(old.valid && old.value !== null && old.value !== undefined);
    const legacy = {
      error: true,
      ...(typeof old.method === "string" && old.method ? { method: old.method } : {}),
      ...(Array.isArray(old.audit) && old.audit.some(isRecord) ? { audit: old.audit.filter(isRecord) } : {}),
    };
    const { method: _m, audit: _a, ...rest } = old;
    void _m;
    void _a;
    return {
      ...rest,
      reasons: old.confidence === "GREEN" ? [] : [reason("LEGACY_TEXT")],
      method: valid ? reason("LEGACY_TEXT") : null,
      audit: [],
      legacy,
    };
  } catch {
    return old;
  }
}

/**
 * One record through `migrateResult`, never throwing: a record that cannot be read is kept (keepAsLegacy) and
 * reported to `onError`.
 * @param {any} r @param {string} where for the report: the result key, with the position in the attempts
 *   history when it is one
 * @param {((e: {key: string, message: string}) => void)|undefined} onError
 * @returns {any}
 */
function migrateOne(r, where, onError) {
  try {
    return migrateResult(r);
  } catch (e) {
    if (onError) onError({ key: where, message: e instanceof Error ? e.message : String(e) });
    return keepAsLegacy(r);
  }
}

/**
 * The persisted page state with every stored result (and every entry of every attempts history) in schema 2. A
 * state that is already at the current `resultSchema` comes back as it is. A record that cannot be read is kept
 * as it was (marked `legacy.error`) and reported through `onError`; one odd record never stops the app from
 * starting (the page logs MIGRATE_RESULT_FAILED).
 * @param {any} st the page state (read from storage, so its shape is not known here)
 * @param {(e: {key: string, message: string}) => void} [onError]
 * @returns {any}
 */
export function migrateState(st, onError) {
  if (!st || typeof st !== "object") return st;
  if (st.resultSchema === RESULT_SCHEMA) return st;
  /** @type {Record<string, any>} */
  const results = {};
  const source = st.results && typeof st.results === "object" ? st.results : {};
  for (const [k, r] of Object.entries(source)) {
    const m = migrateOne(r, k, onError);
    results[k] =
      m && typeof m === "object" && Array.isArray(m.attemptsHistory)
        ? {
            ...m,
            attemptsHistory: m.attemptsHistory.map((/** @type {any} */ h, /** @type {number} */ i) =>
              migrateOne(h, `${k}#${i}`, onError),
            ),
          }
        : m;
  }
  return { ...st, results, resultSchema: RESULT_SCHEMA };
}

/**
 * Where the page keeps the raw state of schema 1 for one release, after it has migrated it (see
 * docs/Known_Issues.md KI-009).
 */
export const LEGACY_BACKUP_KEY = "sai_ios_state_v5_schema1";

/**
 * The most characters of old state worth keeping as a copy. The copy sits in the same storage as the live state
 * and doubles what the state uses there, so a state larger than this is migrated without a copy (the page logs
 * MIGRATE_BACKUP_SKIPPED). Own design value, TUNABLES.md.
 */
export const LEGACY_BACKUP_MAX_CHARS = 600_000;

/**
 * Should the raw text of a stored state be kept as a copy before the migrated state replaces it? Yes when it
 * holds at least one result of schema 1 to migrate, and is not too large. A state with nothing to migrate is
 * not copied: the copy would only duplicate personal data with nothing to recover. Pure: the page does the
 * storing.
 * @param {string|null|undefined} raw the text as it was in storage
 * @param {any} parsed the state parsed from `raw`, before migration
 * @returns {"keep"|"too-large"|"not-needed"}
 */
export function legacyBackupDecision(raw, parsed) {
  if (typeof raw !== "string" || !parsed || typeof parsed !== "object" || parsed.resultSchema === RESULT_SCHEMA)
    return "not-needed";
  const results = parsed.results && typeof parsed.results === "object" ? Object.values(parsed.results) : [];
  if (!results.some(r => !!r && typeof r === "object" && !isStructured(r))) return "not-needed";
  return raw.length <= LEGACY_BACKUP_MAX_CHARS ? "keep" : "too-large";
}
