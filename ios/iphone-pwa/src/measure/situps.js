// Sit-ups: the per-frame posture gate (evalSitUps). Counting and scoring are in situpCounter.js, one state machine for the live
// count and the final score.
import { P, vis, dist2D, angleDeg, sideChain } from "../core/geometry.js";
import { fail } from "../core/result.js";
import { t } from "../core/i18n.js";
import { KNEE_AMBER_DEG, FLAT_TORSO_MAX_DEG, FLAT_HIP_MIN_DEG, TOP_TORSO_MIN_DEG, TOP_HIP_MAX_DEG, scoreSitUpFrames } from "./situpCounter.js";

export { KNEE_AMBER_DEG, newSitUpCount, stepSitUpCount, sitUpResult, foulText } from "./situpCounter.js";

// TEST 9 — SIT-UPS (Scale-free isotropic joint angles + revised KHOJ handbook, Rule 2a, 2b, 2c)
// Enforces:
//  - Rule 1: Lying on floor (rejects standing or upright swinging without lying flat on back <= 28°)
//  - Setup: knees bent (under 90° per the handbook). A larger angle is flagged amber with the angle and never stops the count.
//  - Rule 2a: Hands clasped behind neck/head
//  - Rule 2b: Curl torso up (>= 46°) until elbows reach knees WITHOUT pushing off the floor with the elbow
//  - Rule 2c: Return shoulder blades & elbows flat to floor (torsoDeg <= 28° and hipDeg >= 104°) before next rep counts
/**
 * @typedef {Object} SitUpPosture One frame the posture gate accepted: the angles and points the counter and the overlay read.
 * @property {true} postureOk
 * @property {number} hipDeg
 * @property {number} torsoDeg
 * @property {number} kneeDeg
 * @property {boolean} kneeOver
 * @property {boolean} isSupineFlat
 * @property {boolean} isCurledUp
 * @property {number|null} elbowKnee
 * @property {number} elbowY
 * @property {number} torsoPx
 * @property {number|null} wristEar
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
 * @param {import("../core/types.js").Landmark[]} lm  the 33 pose landmarks, normalised
 * @param {unknown} mask  the segmentation mask; not used here
 * @param {number} W  frame width in pixels
 * @param {number} H  frame height in pixels
 * @returns {SitUpPosture | import("../core/types.js").PostureFail}
 */
export function evalSitUps(lm, mask, W, H) {
  const s = sideChain(lm);
  for (const i of [s.sh, s.hip, s.kn, s.an]) {
    if (!vis(lm, i, 0.38)) {
      return fail(t("Side profile needed (Show Full Legs)", "बगल से दृश्य चाहिए (पूरे पैर दिखाएँ)"),
        t("Lie side-on to the camera: shoulder, hip, bent knees, and ankles must all be visible.", "कैमरे की ओर बगल से लेटें: कंधा, कूल्हा, मुड़े घुटने और टखने साफ़ दिखने चाहिए।"), { gate: "GATE_SITUP_SIDE_PROFILE" });
    }
  }
  /** @param {number} i */
  const p = (i) => P(lm, i, W, H);
  const sh = p(s.sh), hip = p(s.hip), kn = p(s.kn), an = p(s.an);
  const femur = Math.max(dist2D(hip, kn), 1);
  const tibia = Math.max(dist2D(kn, an), 1);
  const torso = Math.max(dist2D(sh, hip), 1);

  // Gate 1: Reject standing upright or kneeling (when ankles are vertically far below hips)
  const legVertDrop = an.y - hip.y;
  if (legVertDrop > 0.70 * (femur + tibia) || (an.y - sh.y > 1.45 * Math.max(Math.abs(sh.x - an.x), 1) && hip.y < kn.y - 0.35 * femur)) {
    return fail(
      t("🚫 FOUL: Standing — Lie on Floor!", "🚫 फाउल: खड़े हैं — ज़मीन पर लेटें!"),
      t("Sit-Ups must be performed lying on the floor with knees bent (standing/vertical posture is rejected).",
        "सिट-अप्स ज़मीन पर पीठ के बल लेटकर घुटने मोड़कर करें (खड़े होना अमान्य है)।"),
      { isWrongExercise: true, gate: "GATE_SITUP_STANDING" }
    );
  }

  const hipDeg = angleDeg(sh, hip, kn);
  // True torso angle relative to horizontal floor: 0° = lying flat on back, 90° = sitting straight upright
  const torsoDeg = Math.atan2(Math.max(0, hip.y - sh.y), Math.abs(sh.x - hip.x) + 1e-6) * 180 / Math.PI;
  const kneeDeg = angleDeg(hip, kn, an);

  const kneeOver = kneeDeg > KNEE_AMBER_DEG;       // flagged amber with the angle; never a foul (owner answer of 30 Nov)

  const hasEl = vis(lm, s.el, 0.35);
  const elPt = hasEl ? p(s.el) : null;
  const elbowKnee = hasEl ? dist2D(/** @type {import("../core/types.js").Point} */ (elPt), kn) / femur : null;   // hasEl means elPt is set
  const elbowY = hasEl ? /** @type {import("../core/types.js").Point} */ (elPt).y : sh.y;
  const wristEar = (vis(lm, s.wr, 0.35) && vis(lm, s.ear, 0.35))
    ? Math.min(dist2D(p(s.wr), p(s.ear)), vis(lm, 0, 0.35) ? dist2D(p(s.wr), p(0)) : 999) / torso
    : null;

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
    torsoPx: torso,
    wristEar,
    shX: sh.x, shY: sh.y,
    hipX: hip.x, hipY: hip.y,
    knX: kn.x, knY: kn.y,
    anX: an.x, anY: an.y,
    liveMetric: stateText,
    reason: kneeOver
      ? t(`Knees over ${KNEE_AMBER_DEG}° are flagged amber; the reps still count. Bend them more if you can.`, `${KNEE_AMBER_DEG}° से अधिक घुटने पीले रंग में चिह्नित होते हैं; सिट-अप फिर भी गिने जाते हैं। हो सके तो और मोड़ें।`)
      : t("Start flat on back (Torso ≤28°) → Curl up to knees (Torso ≥46°, Hip ≤90°) → Return flat to floor (≤28°).",
          "पीठ के बल सीधा लेटें (धड़ ≤28°) → घुटनों तक उठें (धड़ ≥46°, कूल्हा ≤90°) → वापस सीधा लेटें (≤28°)।")
  };
}

/**
 * Final sit-up score from the usable frames (postureOk) of one recording: the same machine the live count runs.
 * @param {import("./situpCounter.js").SitUpFrame[]} ok  usable frames in time order
 * @param {number} windowSec  counting window from the protocol profile (45 s under KHOJ)
 * @param {number|null} [goMs]  time of "go" on the frame clock; null: the first usable frame
 */
export function scoreSitUps(ok, windowSec, goMs = null) { return scoreSitUpFrames(ok, windowSec, goMs); }
