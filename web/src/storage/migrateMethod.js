// Old results: the sentence that said how it was measured, turned into a code with numbers.
import {
  GREEN_FRAME_MS,
  GREEN_MAX_GAPS,
  GREEN_MIN_START_RATIO,
  HEIGHT_GREEN_SPREAD_CM_LEGACY,
} from "../scoring/bands.js";
import { reason } from "../scoring/reasons.js";
import { KNEE_AMBER_DEG } from "../tests/sit-ups/limits.js";

/** @typedef {import("../shared/types.js").ReasonItem} Item */

/** @param {unknown} v @returns {number|null} */
export const num = v => {
  const n = parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
};

/** @param {RegExpMatchArray|null} m @param {number} i @returns {number|null} */
export const g = (m, i) => (m && m[i] !== undefined ? num(m[i]) : null);

/**
 * The old text of the sit-up foul rules, English and Hindi, and the label each stands for.
 * @type {Array<[string, string, string]>}
 */
export const RULE_TEXT = [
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
export function splitCaps(text) {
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
export function parseMethod(base, amber, audit) {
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
export function finishReasonFromAudit(detail) {
  const m = detail.match(/because (.*); capped at amber/);
  const hit = m && FINISH_TEXT.find(([, text]) => text === m[1]);
  return reason("FINISH_FROM_MOTION_CENTRE", { why: hit ? hit[0] : "FINISH_WHY_UNKNOWN" });
}
