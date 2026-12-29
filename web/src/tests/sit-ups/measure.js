// Sit-ups: the per-frame posture gate (evalSitUps). Counting and scoring are in situpCounter.js, one state machine
// for the live count and the final score.
import { P, angleDeg, dist2D, sideChain, vis } from "../../shared/geometry.js";
import { t } from "../../shared/i18n.js";
import { fail } from "../../shared/result.js";
import { rearOfBodyX } from "../../vision/bodyOutline.js";
import { scoreSitUpFrames } from "./countResult.js";
import { FLAT_HIP_MIN_DEG, FLAT_TORSO_MAX_DEG, KNEE_AMBER_DEG, TOP_HIP_MAX_DEG, TOP_TORSO_MIN_DEG } from "./limits.js";

/**
 * Least visibility of the four landmarks the posture gate needs (shoulder, hip, knee, ankle). Moved here
 * unchanged from the first version; tune from validation.
 */
const CORE_MIN_VISIBILITY = 0.38;

/**
 * Least visibility of the elbow, wrist, ear and heel for the rule checks. Moved here unchanged; tune from
 * validation. Below it a landmark is "not seen" and its reading is null, never another landmark's.
 */
const RULE_MIN_VISIBILITY = 0.35;

/**
 * The foot is "ahead" of the hip only when it is at least this share of the torso length away along the floor;
 * under it the direction toward the knees is not known and the elbow-forward reading is null. Own design; tune
 * from validation.
 */
const MIN_DIRECTION_RATIO = 0.05;

/**
 * Half the height of the band of rows, as a share of the torso length, around the hip row where the rear of the
 * body outline (the buttocks) is read. Own design; tune from validation.
 */
const BUTTOCK_BAND_RATIO = 0.15;

// TEST 9 — SIT-UPS (Scale-free isotropic joint angles + revised KHOJ handbook, Rule 2a, 2b, 2c) Enforces:
// - Rule 1: Lying on floor (rejects standing or upright swinging without lying flat on back, torso at most
// FLAT_TORSO_MAX_DEG)
// - Setup: knees bent (under 90° per the handbook). A larger angle is flagged amber with the angle and never stops
// the count.
// - Rule 2a: Hands clasped behind neck/head (wrist to ear)
// - Rule 2b: Curl torso up until elbows come forward and reach the knees WITHOUT pushing off the floor with the
// elbow
// - Rule 2c: Return shoulder blades & elbows flat to floor (torso and hip flat, elbow at the floor line) before
// next rep counts A landmark that is not seen gives null for its reading (elbowY, elbowFwd, wristEar,
// heelButtockPx): it is never replaced by another landmark, and the counter turns "not seen" into an amber result
// with a reason (situpCounter.js).
/**
 * @typedef {Object} SitUpPosture One frame the posture gate accepted: the angles and points the counter and the
 *   overlay read.
 * @property {true} postureOk
 * @property {number} hipDeg
 * @property {number} torsoDeg
 * @property {number} kneeDeg
 * @property {boolean} kneeOver
 * @property {boolean} isSupineFlat
 * @property {boolean} isCurledUp
 * @property {number|null} elbowKnee
 * @property {number|null} elbowY elbow height in pixels; null when the elbow is not seen (never the shoulder's)
 * @property {boolean} elbowSeen
 * @property {number|null} elbowFwd how far the elbow is ahead of the shoulder toward the knees, as a share of
 *   the torso length; null when not known
 * @property {number} floorY the floor line in pixels: the heel when seen, otherwise the ankle
 * @property {boolean} heelSeen
 * @property {boolean} buttockSeen the rear of the body outline (the buttocks) was found
 * @property {number|null} heelButtockPx distance of the heel from the buttocks along the floor in pixels; null
 *   when the heel or the buttocks are not found
 * @property {number} legPx thigh plus shin length in pixels
 * @property {number} torsoPx
 * @property {number|null} wristEar wrist-to-ear distance as a share of the torso length; null when the wrist or
 *   the ear is not seen
 * @property {number} shX
 * @property {number} shY
 * @property {number} hipX
 * @property {number} hipY
 * @property {number} knX
 * @property {number} knY
 * @property {number} anX
 * @property {number} anY
 * @property {string} liveMetric
 * @property {string} reason
 */

/**
 * The posture gate for one frame.
 * @param {import("../../shared/types.js").Landmark[]} lm the 33 pose landmarks, normalised
 * @param {unknown} mask the segmentation mask ({data, w, h, thr} as the page reads it) or null; used for the
 *   rear of the body outline
 * @param {number} W frame width in pixels
 * @param {number} H frame height in pixels
 * @returns {SitUpPosture | import("../../shared/types.js").PostureFail}
 */
export function evalSitUps(lm, mask, W, H) {
  const s = sideChain(lm);
  for (const i of [s.sh, s.hip, s.kn, s.an]) {
    if (!vis(lm, i, CORE_MIN_VISIBILITY)) {
      return fail(
        t("Side profile needed (Show Full Legs)", "बगल से दृश्य चाहिए (पूरे पैर दिखाएँ)"),
        t(
          "Lie side-on to the camera: shoulder, hip, bent knees, and ankles must all be visible.",
          "कैमरे की ओर बगल से लेटें: कंधा, कूल्हा, मुड़े घुटने और टखने साफ़ दिखने चाहिए।",
        ),
        { gate: "GATE_SITUP_SIDE_PROFILE" },
      );
    }
  }
  /** @param {number} i */
  const p = i => P(lm, i, W, H);
  const sh = p(s.sh);
  const hip = p(s.hip);
  const kn = p(s.kn);
  const an = p(s.an);
  const femur = Math.max(dist2D(hip, kn), 1);
  const tibia = Math.max(dist2D(kn, an), 1);
  const torso = Math.max(dist2D(sh, hip), 1);

  // Gate 1: Reject standing upright or kneeling (when ankles are vertically far below hips)
  const legVertDrop = an.y - hip.y;
  if (
    legVertDrop > 0.7 * (femur + tibia) ||
    (an.y - sh.y > 1.45 * Math.max(Math.abs(sh.x - an.x), 1) && hip.y < kn.y - 0.35 * femur)
  ) {
    return fail(
      t("🚫 FOUL: Standing — Lie on Floor!", "🚫 फाउल: खड़े हैं — ज़मीन पर लेटें!"),
      t(
        "Sit-Ups must be performed lying on the floor with knees bent (standing/vertical posture is rejected).",
        "सिट-अप्स ज़मीन पर पीठ के बल लेटकर घुटने मोड़कर करें (खड़े होना अमान्य है)।",
      ),
      { isWrongExercise: true, gate: "GATE_SITUP_STANDING" },
    );
  }

  const hipDeg = angleDeg(sh, hip, kn);
  // True torso angle relative to horizontal floor: 0° = lying flat on back, 90° = sitting straight upright
  const torsoDeg = (Math.atan2(Math.max(0, hip.y - sh.y), Math.abs(sh.x - hip.x) + 1e-6) * 180) / Math.PI;
  const kneeDeg = angleDeg(hip, kn, an);

  const kneeOver = kneeDeg > KNEE_AMBER_DEG; // flagged amber with the angle; never a foul (owner answer of 30 Nov)

  const hasEl = vis(lm, s.el, RULE_MIN_VISIBILITY);
  const elPt = hasEl ? p(s.el) : null;
  // hasEl means elPt is set
  const elbowKnee = hasEl ? dist2D(/** @type {import("../../shared/types.js").Point} */ (elPt), kn) / femur : null;
  const elbowY = elPt ? elPt.y : null; // a hidden elbow is null: the shoulder is never used in its place
  // 2a: the wrist to the ear only (the nose is not used: a hand near the nose is not behind the neck).
  const wristEar =
    vis(lm, s.wr, RULE_MIN_VISIBILITY) && vis(lm, s.ear, RULE_MIN_VISIBILITY)
      ? dist2D(p(s.wr), p(s.ear)) / torso
      : null;
  // 2c and the heel check: the floor line is the heel when it is seen, otherwise the ankle (the ankle is always
  // seen here: the gate needs it).
  const heelSeen = vis(lm, s.heel, RULE_MIN_VISIBILITY);
  const heelPt = heelSeen ? p(s.heel) : null;
  const floorY = heelPt ? heelPt.y : an.y;
  // The heel to the BUTTOCKS (KHOJ Test 9), not the hip joint: the buttocks are the end of the body outline (the
  // segmentation mask) away from the feet, read at the rows of the hip. Only once the athlete is curled up: lying
  // flat the outline at that row runs on along the back to the head. No outline, or a hip outside it: null, never
  // the hip.
  const toFeet = an.x - hip.x;
  const rearX =
    heelPt && torsoDeg >= TOP_TORSO_MIN_DEG && Math.abs(toFeet) >= MIN_DIRECTION_RATIO * torso
      ? rearOfBodyX(
          /** @type {import("../../vision/bodyOutline.js").Mask|null} */ (mask),
          W,
          H,
          hip,
          toFeet > 0 ? -1 : 1,
          BUTTOCK_BAND_RATIO * torso,
        )
      : null;
  const heelButtockPx = heelPt && rearX !== null ? Math.abs(heelPt.x - rearX) : null;
  // 2b "elbows forward": the elbow's distance ahead of the shoulder along the floor, toward the feet.
  const elbowFwd =
    elPt && Math.abs(toFeet) >= MIN_DIRECTION_RATIO * torso ? ((elPt.x - sh.x) * Math.sign(toFeet)) / torso : null;

  const isSupineFlat = torsoDeg <= FLAT_TORSO_MAX_DEG && hipDeg >= FLAT_HIP_MIN_DEG;
  const isCurledUp = torsoDeg >= TOP_TORSO_MIN_DEG && hipDeg <= TOP_HIP_MAX_DEG;

  const kneeText = kneeOver
    ? `${t("Knee", "घुटना")} ${kneeDeg.toFixed(0)}° ⚠ ${t(`over ${KNEE_AMBER_DEG}°`, `${KNEE_AMBER_DEG}° से अधिक`)}`
    : `${t("Knee", "घुटना")} ${kneeDeg.toFixed(0)}° ✓`;
  let stateText;
  if (isSupineFlat) {
    stateText = `✅ ${t("FLAT ON BACK", "पीठ के बल लेटे हैं")} (${torsoDeg.toFixed(0)}°) · ${kneeText} — ⬆️ ${t("Curl Up!", "ऊपर उठें!")}`;
  } else if (isCurledUp) {
    stateText = `⬆️ ${t("TOP CURL", "ऊपर उठे")} (Hip ${hipDeg.toFixed(0)}°) · ${kneeText} — ⬇️ ${t("Return Flat!", "वापस सीधा लेटें!")}`;
  } else {
    stateText = `${t("Torso", "धड़")} ${torsoDeg.toFixed(0)}° · ${t("Hip", "कूल्हा")} ${hipDeg.toFixed(0)}° · ${kneeText}`;
  }

  return {
    postureOk: true,
    hipDeg,
    torsoDeg,
    kneeDeg,
    kneeOver,
    isSupineFlat,
    isCurledUp,
    elbowKnee,
    elbowY,
    elbowSeen: hasEl,
    elbowFwd,
    floorY,
    heelSeen,
    buttockSeen: rearX !== null,
    heelButtockPx,
    legPx: femur + tibia,
    torsoPx: torso,
    wristEar,
    shX: sh.x,
    shY: sh.y,
    hipX: hip.x,
    hipY: hip.y,
    knX: kn.x,
    knY: kn.y,
    anX: an.x,
    anY: an.y,
    liveMetric: stateText,
    reason: kneeOver
      ? t(
          `Knees over ${KNEE_AMBER_DEG}° are flagged amber; the reps still count. Bend them more if you can.`,
          `${KNEE_AMBER_DEG}° से अधिक घुटने पीले रंग में चिह्नित होते हैं; सिट-अप फिर भी गिने जाते हैं। हो सके तो और मोड़ें।`,
        )
      : t(
          `Start flat on back (Torso ≤${FLAT_TORSO_MAX_DEG}°) → Curl up to knees (Torso ≥${TOP_TORSO_MIN_DEG}°, Hip ≤${TOP_HIP_MAX_DEG}°) → Return flat to floor (≤${FLAT_TORSO_MAX_DEG}°).`,
          `पीठ के बल सीधा लेटें (धड़ ≤${FLAT_TORSO_MAX_DEG}°) → घुटनों तक उठें (धड़ ≥${TOP_TORSO_MIN_DEG}°, कूल्हा ≤${TOP_HIP_MAX_DEG}°) → वापस सीधा लेटें (≤${FLAT_TORSO_MAX_DEG}°)।`,
        ),
  };
}

/**
 * Final sit-up score from the recorded frames of one recording: the same machine the live count runs.
 * @param {import("./counter.js").SitUpFrame[]} frames the frames in time order, including those with no usable
 *   pose (they count toward SITUP_FRAMES_MISSING)
 * @param {number} windowSec counting window from the protocol profile (45 s under KHOJ)
 * @param {number|null} [goMs] time of "go" on the frame clock; null: the first usable frame
 * @param {{scale?: import("./counter.js").SitUpScale|null}} [o] the scale for the heel check (a tape reference
 *   or the athlete's measured height); none: that check is amber
 */
export function scoreSitUps(frames, windowSec, goMs = null, o = {}) {
  return scoreSitUpFrames(frames, windowSec, goMs, o);
}
