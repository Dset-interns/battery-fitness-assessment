// @ts-nocheck
// Sit and reach: one live camera frame.
import { state } from "../../app/state.js";
import { sitReachRules } from "../../protocol/sitReach.js";
import { P, angleDeg, dist2D, sideChain, vis } from "../../shared/geometry.js";
import { t } from "../../shared/i18n.js";
import { fail } from "../../shared/result.js";
import { getAthleteRefHeightCm } from "../shared/athleteHeight.js";
import { findFingertip } from "./fingertip.js";
import { SITREACH_LM_MIN_VIS, fingertipOffsetCm, footElevationDeg, heelGapCm, palmTiltRatio } from "./measure.js";

// TEST 3 — SIT AND REACH Uses Rung 1/2 (tapped ruler/box scale) when calibrated, OR Rung 3 (athlete's measured
// height / tibia scale) automatically!
export function evalSitReach(lm, mask, W, H, calib, athlete) {
  const s = sideChain(lm);
  for (const i of [s.sh, s.hip, s.kn, s.an]) {
    if (!vis(lm, i, 0.42)) {
      return fail(
        t("Side profile required", "बगल से दृश्य चाहिए"),
        t(
          "Camera at your side: shoulder, hip, knee, ankle, toes and hands visible.",
          "कैमरा बगल में रखें: कंधा, कूल्हा, घुटना, टखना और हाथ दिखें।",
        ),
        { gate: "GATE_SITREACH_SIDE_PROFILE" },
      );
    }
  }
  if (!vis(lm, s.wr, 0.38) && !vis(lm, s.idx, 0.38)) {
    return fail(
      t("Hands not visible", "हाथ नहीं दिख रहे"),
      t("Keep your reaching hands visible in frame.", "अपने हाथ फ्रेम में रखें।"),
      { gate: "GATE_HANDS_NOT_VISIBLE" },
    );
  }
  const p = i => P(lm, i, W, H);
  const hip = p(s.hip);
  const kn = p(s.kn);
  const an = p(s.an);
  const sh = p(s.sh);
  const wr = vis(lm, s.wr, 0.35) ? p(s.wr) : p(s.idx);
  const ft = vis(lm, s.ft, 0.35) ? p(s.ft) : an;
  const heel = vis(lm, s.heel, 0.35) ? p(s.heel) : an;

  const legLen = dist2D(hip, an);
  const legSlope = (Math.abs(Math.atan2(an.y - hip.y, Math.abs(an.x - hip.x) + 1e-6)) * 180) / Math.PI;
  if (legSlope > 34 || legLen < 0.14 * Math.max(W, H)) {
    return fail(
      `${t("Not seated on floor", "ज़मीन पर नहीं बैठे")} (${legSlope.toFixed(0)}°)`,
      t(
        "Wrong posture/exercise: Sit flat on the floor with legs extended horizontally!",
        "ज़मीन पर बैठकर पैर सीधे फैलाएँ (खड़े होने पर अमान्य)।",
      ),
      { gate: "GATE_NOT_SEATED", isWrongExercise: true },
    );
  }
  if (sh.y > hip.y + 0.08 * legLen) {
    return fail(
      t("Lying flat (not seated)", "लेटे हुए हैं"),
      t("Sit upright with legs extended forward for Sit & Reach.", "सिट एंड रीच के लिए बैठकर आगे झुकें।"),
      { gate: "GATE_LYING_FLAT", isWrongExercise: true },
    );
  }

  const kneeDegPrimary = angleDeg(hip, kn, an);
  // Also check the opposite knee if clearly visible so bending either knee is caught
  const oHip = s.hip === 23 ? 24 : 23;
  const oKn = s.kn === 25 ? 26 : 25;
  const oAn = s.an === 27 ? 28 : 27;
  // The far knee counts only when its three landmarks are seen; when they are not, the result says so
  // (otherKneeSeen false -> SITREACH_KNEE_UNVERIFIED) instead of taking the hidden knee as straight (180 degrees),
  // which is what this used to do silently.
  const otherKneeSeen = vis(lm, oHip, 0.5) && vis(lm, oKn, 0.5) && vis(lm, oAn, 0.5);
  const kneeDegOther = otherKneeSeen ? angleDeg(p(oHip), p(oKn), p(oAn)) : 180;
  const kneeDeg = Math.min(kneeDegPrimary, kneeDegOther);

  // Detect if the knee is lifted UP off the hip->ankle floor line ("knees up"):
  // On a flat floor, the knee Y must stay on/near the line connecting hip.y and an.y,
  // and the thigh (hip->kn) must not slope upward toward the chest.
  const floorYAtKnee = 0.5 * (hip.y + an.y);
  const kneeLiftRatio = (floorYAtKnee - kn.y) / legLen;
  // The far knee against the far leg's own line: from a phone above the floor the far leg lies higher in the
  // picture, and against the near leg a straight knee looked lifted
  const farLine = vis(lm, oHip, 0.5) && vis(lm, oAn, 0.5) ? 0.5 * (p(oHip).y + p(oAn).y) : floorYAtKnee;
  const otherKneeLiftRatio = vis(lm, oKn, 0.5) ? (farLine - p(oKn).y) / legLen : 0;
  const maxKneeLiftRatio = Math.max(kneeLiftRatio, otherKneeLiftRatio);
  const thighUpFoul = kn.y < hip.y - 0.04 * legLen;

  const trunkDeg = angleDeg(sh, hip, kn);
  const u = { x: (an.x - hip.x) / legLen, y: (an.y - hip.y) / legLen };
  const handLm = vis(lm, s.idx, 0.38) ? p(s.idx) : wr;
  // The fingertip: the outline followed on from the knuckle, or worked out from the hand when the leg or the foot
  // is in the way (src/tests/sit-reach/fingertip.js)
  const tip = findFingertip(mask, W, H, {
    wrist: vis(lm, s.idx, 0.38) ? wr : handLm,
    knuckle: handLm,
    hip,
    knee: kn,
    ankle: an,
    heel,
    toe: ft,
    u,
  });
  const tipProj = (tip.x - ft.x) * u.x + (tip.y - ft.y) * u.y;

  // Handbook Test III: the 23 cm mark is on the HEEL line. The reach below is measured from the toes; the gap between
  // heel and toes is added once, to the score (heelOffsetCm), so it must not also be added here.
  const heelSeen = vis(lm, s.heel, 0.35);
  const reachPx = tipProj;
  const refLine = heelSeen ? t("vs heel line", "एड़ी रेखा से") : t("vs toes", "पंजों से");
  const tipPt = tip;
  // Projection of fingertips from hip along the leg axis (0.0 = hip, ~0.52 = knee, 1.0 = ankle)
  const handLegRatio = ((tipPt.x - hip.x) * u.x + (tipPt.y - hip.y) * u.y) / legLen;

  // Scale selection: Rung 1/2 (tapped ruler) -> Rung 3 (athlete's measured height / full leg & tibia length)
  let cmPerPx = calib?.cmPerPx || null;
  let scaleMode = calib ? "Rung 1/2 Ruler" : "Rung 3 Segment Scale";
  if (!cmPerPx) {
    const refHeightCm = getAthleteRefHeightCm(athlete);
    const tibiaCm = refHeightCm * 0.242;
    const tibiaPx = Math.max(legLen * 0.46, dist2D(kn, an));
    cmPerPx = tibiaCm / tibiaPx;
  }

  const reachCm = reachPx * cmPerPx; // relative to the toes, used for posture gating only
  // tape mark that sits on the heel line (protocol)
  const boxOffset = state.boxZeroCm !== undefined ? state.boxZeroCm : sitReachRules().heelLineCm;
  // Revised handbook: the score is the tape reading and 23 cm is the heel line, so measure from the heel, not the toes.
  const heelOffsetCm = Math.max(0, ((ft.x - heel.x) * u.x + (ft.y - heel.y) * u.y) * cmPerPx);
  const scoreCm = boxOffset + reachCm + heelOffsetCm;
  // The readings of the KHOJ Test 3 rule checks. null means "could not be read in this frame" (a landmark not
  // seen): the scorer then says the check is unverified (amber with a reason). Nothing is taken from another
  // landmark.
  const MV = SITREACH_LM_MIN_VIS;
  const oHeel = s.heel === 29 ? 30 : 29;
  const heelLineSeen = vis(lm, s.heel, 0.35) && vis(lm, s.ft, 0.35);
  const footElevationDegNow = vis(lm, s.heel, MV) && vis(lm, s.ft, MV) ? footElevationDeg(p(s.heel), p(s.ft), u) : null;
  const heelGapNow = vis(lm, s.heel, MV) && vis(lm, oHeel, MV) ? heelGapCm(p(s.heel), p(oHeel), cmPerPx) : null;
  const fingertipOffsetNow = vis(lm, 19, MV) && vis(lm, 20, MV) ? fingertipOffsetCm(p(19), p(20), u, cmPerPx) : null;
  const pinkyId = s.wr === 15 ? 17 : 18;
  const thumbId = s.wr === 15 ? 21 : 22;
  const palmTiltNow =
    vis(lm, s.wr, MV) && vis(lm, s.idx, MV) && vis(lm, pinkyId, MV) && vis(lm, thumbId, MV)
      ? palmTiltRatio(p(thumbId), p(pinkyId), p(s.wr), p(s.idx), u)
      : null;
  // Knees are flat & straight ONLY if angle >= 165°, knee is not lifted above floor line, thigh doesn't point up,
  // and trunk-thigh angle >= 22° (A trunk-thigh angle under 22° used to count as "knees up" too, but a deep
  // forward fold also makes that angle small, so the most flexible athletes were fouled. Bent knees are already
  // caught by the 165° angle.)
  const kneeUp = maxKneeLiftRatio > 0.058 || thighUpFoul;
  const kneeOk = kneeDeg >= 165 && !kneeUp;
  const kneeWhyEn = kneeDeg < 165 ? `knees bent (${kneeDeg.toFixed(0)}° < 165°)` : "knee lifted off the floor";
  const kneeWhyHi = kneeDeg < 165 ? `घुटने मुड़े (${kneeDeg.toFixed(0)}° < 165°)` : "घुटना ज़मीन से उठा";
  const isReaching = handLegRatio >= 0.68 && trunkDeg <= 78 && reachCm >= -18.0;

  // SAI Handbook Test III Two-Hand Symmetry Check (hands must be on top of each other or side-by-side, not a
  // one-arm reach):
  // null: the two wrists were not both seen (it used to be 0, which passed the check silently)
  let handAsymmetryCm = null;
  if (vis(lm, 15, 0.55) && vis(lm, 16, 0.55)) {
    const wL = p(15);
    const wR = p(16);
    const diffProjPx = Math.abs((wL.x - wR.x) * u.x + (wL.y - wR.y) * u.y);
    handAsymmetryCm = diffProjPx * cmPerPx;
  }

  return {
    postureOk: true,
    kneeOk,
    kneeUp,
    kneeDeg,
    maxKneeLiftRatio,
    trunkDeg,
    handLegRatio,
    handAsymmetryCm,
    fingertipOffsetCm: fingertipOffsetNow,
    palmTiltRatio: palmTiltNow,
    footElevationDeg: footElevationDegNow,
    heelGapCm: heelGapNow,
    otherKneeSeen,
    heelLineSeen,
    isReaching,
    reachPx,
    reachCm,
    heelOffsetCm,
    scoreCm,
    cmPerPx,
    scaleMode,
    refLine,
    tipX: tip.x,
    tipY: tip.y,
    toeX: ft.x,
    toeY: ft.y,
    tipSource: tip.source,
    liveMetric: !kneeOk
      ? `${t("FOUL", "फाउल")}: ${t(kneeWhyEn, kneeWhyHi)}`
      : isReaching
        ? t("Reaching", "पहुँच रहे हैं")
        : t("Seated — bend forward & reach toward toes", "बैठे हैं — आगे झुकें और पंजों की ओर हाथ बढ़ाएँ"),
    reason: !kneeOk
      ? `${t("Keep both knees straight and flat on the floor", "दोनों घुटने सीधे और ज़मीन पर रखें")} (${t("knee", "घुटना")} ${kneeDeg.toFixed(0)}°${kneeUp ? ", " + t("lifted", "उठा") : ""})`
      : isReaching
        ? `${scaleMode} · ${t("Knee", "घुटना")} ${kneeDeg.toFixed(0)}° ✓ · ${t("Reach", "पहुँच")} ${scoreCm.toFixed(1)} cm`
        : `${t("Trunk", "धड़")} ${trunkDeg.toFixed(0)}° — ${t("Lean forward and slide hands past knees toward toes", "आगे झुकें और हाथों को घुटनों से आगे पंजों की ओर ले जाएँ")}`,
  };
}
