// Moved unchanged from ios/iphone-pwa/index.html by tools/refactor/extract_core_situps.py (task A1).
import { median, pct, medianFilter } from "../core/numeric.js";
import { P, vis, dist2D, angleDeg, sideChain } from "../core/geometry.js";
import { fail } from "../core/result.js";
import { t } from "../core/i18n.js";

export const SITUP_KNEE_MAX = 100;

// TEST 9 — SIT-UPS (Scale-free isotropic joint angles + revised KHOJ handbook, Rule 2a, 2b, 2c)
// Enforces:
//  - Rule 1: Lying on floor (rejects standing or upright swinging without lying flat on back <= 28°)
//  - Setup: Knees MUST be bent (under 90° per the handbook, 100° used for pose noise) with knee apex raised above the hip-ankle floor line
//  - Rule 2a: Hands clasped behind neck/head
//  - Rule 2b: Curl torso up (>= 46°) until elbows reach knees WITHOUT pushing off the floor with the elbow
//  - Rule 2c: Return shoulder blades & elbows flat to floor (torsoDeg <= 28° and hipDeg >= 104°) before next rep counts
export function evalSitUps(lm, mask, W, H) {
  const s = sideChain(lm);
  for (const i of [s.sh, s.hip, s.kn, s.an]) {
    if (!vis(lm, i, 0.38)) {
      return fail(t("Side profile needed (Show Full Legs)", "बगल से दृश्य चाहिए (पूरे पैर दिखाएँ)"),
        t("Lie side-on to the camera: shoulder, hip, bent knees, and ankles must all be visible.", "कैमरे की ओर बगल से लेटें: कंधा, कूल्हा, मुड़े घुटने और टखने साफ़ दिखने चाहिए।"));
    }
  }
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
      { isWrongExercise: true }
    );
  }

  const hipDeg = angleDeg(sh, hip, kn);
  // True torso angle relative to horizontal floor: 0° = lying flat on back, 90° = sitting straight upright
  const torsoDeg = Math.atan2(Math.max(0, hip.y - sh.y), Math.abs(sh.x - hip.x) + 1e-6) * 180 / Math.PI;
  const kneeDeg = angleDeg(hip, kn, an);

  // Knee apex must rise above (smaller Y than) the hip-to-ankle floor baseline AND knee angle must be bent (≤ SITUP_KNEE_MAX)
  const floorLineY = 0.5 * (hip.y + an.y);
  const kneeApexRiseRatio = (floorLineY - kn.y) / femur;
  const kneeBentOk = kneeDeg <= SITUP_KNEE_MAX && kneeDeg >= 40 && kneeApexRiseRatio >= 0.12;

  const hasEl = vis(lm, s.el, 0.35);
  const elPt = hasEl ? p(s.el) : null;
  const elbowKnee = hasEl ? dist2D(elPt, kn) / femur : null;
  const elbowY = hasEl ? elPt.y : sh.y;
  const wristEar = (vis(lm, s.wr, 0.35) && vis(lm, s.ear, 0.35))
    ? Math.min(dist2D(p(s.wr), p(s.ear)), vis(lm, 0, 0.35) ? dist2D(p(s.wr), p(0)) : 999) / torso
    : null;

  const isSupineFlat = torsoDeg <= 28 && hipDeg >= 104;
  const isCurledUp = torsoDeg >= 46 && hipDeg <= 90;

  let stateText;
  if (!kneeBentOk) {
    stateText = `🚫 ${t("FOUL: Knees Straight", "फाउल: घुटने सीधे हैं")} (${kneeDeg.toFixed(0)}° > ${SITUP_KNEE_MAX}°) — ${t("BEND KNEES!", "घुटने मोड़ें!")}`;
  } else if (isSupineFlat) {
    stateText = `✅ ${t("FLAT ON BACK", "पीठ के बल लेटे हैं")} (${torsoDeg.toFixed(0)}°) · ${t("Knee", "घुटना")} ${kneeDeg.toFixed(0)}° ✓ — ⬆️ ${t("Curl Up!", "ऊपर उठें!")}`;
  } else if (isCurledUp) {
    stateText = `⬆️ ${t("TOP CURL", "ऊपर उठे")} (Hip ${hipDeg.toFixed(0)}°) · ${t("Knee", "घुटना")} ${kneeDeg.toFixed(0)}° ✓ — ⬇️ ${t("Return Flat!", "वापस सीधा लेटें!")}`;
  } else {
    stateText = `${t("Torso", "धड़")} ${torsoDeg.toFixed(0)}° · ${t("Hip", "कूल्हा")} ${hipDeg.toFixed(0)}° · ${t("Knee", "घुटना")} ${kneeDeg.toFixed(0)}° ✓`;
  }

  return {
    postureOk: true,
    hipDeg,
    torsoDeg,
    kneeDeg,
    kneeBentOk,
    kneeApexRiseRatio,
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
    reason: !kneeBentOk
      ? t("🚫 FOUL (Setup): Your knees are straight! Bend your knees (~90°) with feet flat on the floor.", "🚫 फाउल (सेटअप): आपके घुटने सीधे हैं! घुटनों को ~90° मोड़ें और पैर ज़मीन पर रखें।")
      : t("Start flat on back (Torso ≤28°) → Curl up to knees (Torso ≥46°, Hip ≤88°) → Return flat to floor (≤28°).",
          "पीठ के बल सीधा लेटें (धड़ ≤28°) → घुटनों तक उठें (धड़ ≥46°) → वापस सीधा लेटें (≤28°)।")
  };
}

// Live sit-up counter for the capture screen. It follows the same cycle as the final analysis (flat on the back, curl to
// 46° or more with the hip at 90° or less, back flat again) and applies the fouls that one rep's frames can show: bent
// knees, hands clasped, a full curl, elbows to the knees. The count is provisional: the result after the recording is the one
// that counts, because it also checks the elbow push-off (2b) and the elbows returning flat (2c) over the whole attempt.
export function newLiveSit(windowSec = 45) { return { windowSec, phase: "WAIT", t0: null, lastT: 0, buf: [], down: [], up: [], reps: 0, fouls: 0, flash: null, flashAt: 0, done: false }; }
export function liveSitStep(S, f) {
  if (S.done || !f.postureOk || typeof f.torsoDeg !== "number" || typeof f.hipDeg !== "number") return S;
  if (S.t0 === null) S.t0 = f.t;
  S.lastT = f.t;
  if (f.t > S.t0 + S.windowSec * 1000) { S.done = true; return S; }      // the count stops at the end of the window (45 s under KHOJ)
  S.buf.push(f); if (S.buf.length > 3) S.buf.shift();
  const med3 = (k) => median(S.buf.map(x => x[k]));
  const tor = med3("torsoDeg"), hip = med3("hipDeg");
  const g = { ...f, torsoSm: tor, hipSm: hip };
  const flat = tor <= 28 && hip >= 104;
  if (S.phase === "WAIT") { if (flat) { S.phase = "DOWN"; S.down = [g]; } return S; }
  if (S.phase === "DOWN") { S.down.push(g); if (tor >= 46 && hip <= 90) { S.phase = "UP"; S.up = [g]; } return S; }
  S.up.push(g);
  if (!flat) return S;
  const rep = S.down.concat(S.up), fouls = [];
  const kn = rep.map(x => x.kneeDeg).filter(v => typeof v === "number");
  if ((kn.length && pct(kn, 0.85) > SITUP_KNEE_MAX) || rep.filter(x => x.kneeBentOk === false).length > rep.length * 0.30) fouls.push(["knees straight", "घुटने सीधे"]);
  const we = rep.map(x => x.wristEar).filter(v => typeof v === "number");
  if (we.length && median(we) > 0.85) fouls.push(["hands off the neck", "हाथ गर्दन से हटे"]);
  if (Math.max(...S.up.map(x => x.torsoSm)) - Math.min(...S.down.map(x => x.torsoSm)) < 24) fouls.push(["partial curl", "अधूरा कर्ल"]);
  const ek = S.up.map(x => x.elbowKnee).filter(v => typeof v === "number");
  if (ek.length && Math.min(...ek) > 0.68) fouls.push(["elbows did not reach knees", "कोहनी घुटनों तक नहीं पहुँची"]);
  if (fouls.length) { S.fouls++; S.flash = { ok: false, why: fouls[0] }; } else { S.reps++; S.flash = { ok: true }; }
  S.flashAt = performance.now();
  S.phase = "DOWN"; S.down = [g]; S.up = [];
  return S;
}

/**
 * Final sit-up score from the usable frames (postureOk) of one recording.
 * windowSec: the counting window from the protocol profile (45 s under KHOJ).
 * Moved unchanged from computeAttemptResultCore apart from the window, which is now a parameter.
 */
export function scoreSitUps(ok, windowSec) {
  const t0 = ok[0].t;
  const windowCutMs = t0 + windowSec * 1000.0;

  const hipSm = medianFilter(ok.map(f => f.hipDeg), 3);
  const torsoSm = medianFilter(ok.map(f => f.torsoDeg ?? 45), 3);
  const kneeSm = medianFilter(ok.map(f => f.kneeDeg ?? 90), 3);
  const elYSm = medianFilter(ok.map(f => f.elbowY ?? f.shY ?? 0), 3);
  const medTorsoPx = Math.max(40, median(ok.map(f => f.torsoPx || 120)));
  const floorElbowY = pct(elYSm, 0.88);

  const minHip = pct(hipSm, 0.05), maxHip = pct(hipSm, 0.95), hipRange = maxHip - minHip;
  const minTorso = pct(torsoSm, 0.08), maxTorso = pct(torsoSm, 0.92), torsoRange = maxTorso - minTorso;
  const medKnee = median(kneeSm);
  const straightKneeRatio = ok.filter((f, idx) => kneeSm[idx] > SITUP_KNEE_MAX || f.kneeBentOk === false).length / ok.length;

  // 1. Check Bent Knees across the attempt
  if (medKnee > SITUP_KNEE_MAX || straightKneeRatio > 0.65) {
    return {
      valid: false, value: null, unit: "reps", confidence: "RED",
      method: t(`FOUL (Setup) — Knees straight (${medKnee.toFixed(0)}° > ${SITUP_KNEE_MAX}°)`, `फाउल (सेटअप) — घुटने सीधे हैं (${medKnee.toFixed(0)}° > ${SITUP_KNEE_MAX}°)`),
      audit: [{
        label: "Setup Foul (Knees Straight)",
        detail: `Attempt rejected: Knees remained straight (${medKnee.toFixed(0)}° > ${SITUP_KNEE_MAX}° max allowed). You must bend your knees (~90°) with feet flat on the floor.`,
        valid: false
      }]
    };
  }

  // 2. Check Rule 2c: Swinging/rocking in an upright seated position without ever lying flat on back (torso <= 28°)
  if (minTorso > 28 || maxHip < 102) {
    return {
      valid: false, value: null, unit: "reps", confidence: "RED",
      method: t(`FOUL (Rule 2c) — Swinging upright without lying flat (min torso ${minTorso.toFixed(0)}° > 28°)`,
                `फाउल — पीठ के बल सीधा लेटे बिना ऊपर ही झूलना (न्यूनतम धड़ ${minTorso.toFixed(0)}° > 28°)`),
      audit: [{
        label: "Upright Swinging Rejected",
        detail: `Attempt rejected: Athlete stayed upright (min torso angle ${minTorso.toFixed(0)}° above floor; must lie flat ≤28° with hip ≥104° between every rep).`,
        valid: false
      }]
    };
  }

  // 3. Check minimum range of motion (both hip flexion and torso elevation off floor)
  if (hipRange < 25 || torsoRange < 24) {
    return {
      valid: false, value: null, unit: "reps", confidence: "RED",
      method: t(`No sit-up curl cycle (Torso Δ${torsoRange.toFixed(0)}°, Hip Δ${hipRange.toFixed(0)}°)`, "सिट-अप गति नहीं मिली"),
      audit: [{
        label: "Insufficient Range of Motion",
        detail: `Torso lifted only ${torsoRange.toFixed(0)}° and hip flexed ${hipRange.toFixed(0)}° (requires ≥25° full curl from flat supine to knees and back).`,
        valid: false
      }]
    };
  }

  // State machine:
  // WAIT_SUPINE -> must first lie genuinely flat on back (torsoSm <= 28° AND hipSm >= 104°) to enter DOWN
  // DOWN        -> begins rising when torsoSm > 32° or hipSm < 100°; reaches UP when torsoSm >= 46° AND hipSm <= 90°
  // UP          -> completes rep when returning shoulder blades & elbows flat to floor (torsoSm <= 28° AND hipSm >= 104°)
  let phase = "WAIT_SUPINE";
  let down = [], up = [];
  let prevRepEndTimeMs = null;
  let riseStartTimeMs = null;
  let riseMinElbowY = Infinity;
  let elbowPushoffDetected = false;
  const audit = [];
  let validReps = 0;

  for (let i = 0; i < ok.length; i++) {
    if (ok[i].t > windowCutMs) break; // Handbook rule: the count stops at the end of the window (45 s under KHOJ, set by the protocol profile)

    const hAng = hipSm[i], tAng = torsoSm[i], kAng = kneeSm[i], eY = elYSm[i];
    const f = { ...ok[i], hipSm: hAng, torsoSm: tAng, kneeSm: kAng, elYSm: eY };

    if (phase === "WAIT_SUPINE") {
      if (tAng <= 28 && hAng >= 104) {
        phase = "DOWN";
        down = [f];
        riseStartTimeMs = null;
        riseMinElbowY = eY;
        elbowPushoffDetected = false;
      }
    } else if (phase === "DOWN") {
      down.push(f);
      if (tAng > 32 && riseStartTimeMs === null) {
        riseStartTimeMs = f.t;
        riseMinElbowY = eY;
      }
      if (riseStartTimeMs !== null) {
        riseMinElbowY = Math.min(riseMinElbowY, eY);
        // Rule 2b: elbow driving downward toward floor (Y increasing) while torso rises
        if ((eY - riseMinElbowY) > 0.25 * medTorsoPx) {
          elbowPushoffDetected = true;
        }
      }
      if (tAng >= 46 && hAng <= 90) {
        if (riseStartTimeMs === null) riseStartTimeMs = f.t;
        phase = "UP";
        up = [f];
      }
    } else if (phase === "UP") {
      up.push(f);
      // Complete rep only when returning flat on back (Rule 2c: torso <= 28° and hip >= 104°)
      if (tAng <= 28 && hAng >= 104) {
        const repFrames = [...down, ...up];
        const ek = up.map(x => x.elbowKnee).filter(v => v !== null);
        const we = repFrames.map(x => x.wristEar).filter(v => v !== null);
        const repKnees = repFrames.map(x => x.kneeSm);
        const maxKneeInRep = pct(repKnees, 0.85);
        const straightFramesInRep = repFrames.filter(x => x.kneeSm > SITUP_KNEE_MAX || x.kneeBentOk === false).length;
        const minHipInUp = Math.min(...up.map(x => x.hipSm));
        const maxTorsoInUp = Math.max(...up.map(x => x.torsoSm));
        const minTorsoInDown = Math.min(...down.map(x => x.torsoSm));
        const restSec = (prevRepEndTimeMs !== null && riseStartTimeMs !== null)
          ? Math.max(0, (riseStartTimeMs - prevRepEndTimeMs) / 1000.0)
          : 0;

        const fouls = [];
        // Setup: knees must stay bent (<= SITUP_KNEE_MAX). The no-resting rule was removed in the revised handbook.
        if (false && restSec > 3.0) { // 'no resting' rule removed in the revised handbook
          fouls.push(`resting ${restSec.toFixed(1)}s between sit-ups`);
        }
        if (maxKneeInRep > SITUP_KNEE_MAX || straightFramesInRep > repFrames.length * 0.30) {
          fouls.push(`Setup: knees straight (${maxKneeInRep.toFixed(0)}° > ${SITUP_KNEE_MAX}°)`);
        }
        // Rule 2a: Fingers clasped behind neck
        if (we.length && median(we) > 0.85) {
          fouls.push("Rule 2a: hands unclasped from neck/head");
        }
        // Rule 2b: Elbows forward to touch knees WITHOUT pushing off floor with elbow
        if (elbowPushoffDetected) {
          fouls.push("Rule 2b: pushed off the floor with elbow during rise");
        }
        if (maxTorsoInUp < 46 || (maxTorsoInUp - minTorsoInDown) < 24) {
          fouls.push(`Rule 2b: partial curl (torso ${maxTorsoInUp.toFixed(0)}° < 46°)`);
        }
        if (ek.length && Math.min(...ek) > 0.68) {
          fouls.push("Rule 2b: elbows did not reach knees");
        }
        // Rule 2c: Return elbows & back flat to surface
        if (eY < floorElbowY - 0.55 * medTorsoPx) {
          fouls.push("Rule 2c: elbows did not return flat to the floor");
        }

        const repOk = fouls.length === 0;
        if (repOk) validReps++;
        audit.push({
          label: `Rep #${audit.length + 1}`,
          detail: repOk
            ? `✅ Valid rep · Flat ${minTorsoInDown.toFixed(0)}° → Curl ${maxTorsoInUp.toFixed(0)}° (Hip ${minHipInUp.toFixed(0)}°, Knee ${median(repKnees).toFixed(0)}° ✓) → Flat ${tAng.toFixed(0)}°`
            : `🚫 FOUL — ${fouls.join(" · ")}`,
          valid: repOk
        });
        prevRepEndTimeMs = f.t;
        phase = "DOWN";
        down = [f];
        riseStartTimeMs = null;
        riseMinElbowY = eY;
        elbowPushoffDetected = false;
      }
    }
  }

  // If athlete curled up at the end and oscillated upright without returning flat to floor (Rule 2c violation):
  if (phase === "UP" && up.length >= 4) {
    const endTorso = up[up.length - 1].torsoSm;
    audit.push({
      label: `Rep #${audit.length + 1}`,
      detail: `🚫 FOUL — Rule 2c: Did not return flat to floor after curl (ended upright at torso ${endTorso.toFixed(0)}° > 28°)`,
      valid: false
    });
  }

  if (!audit.length || validReps === 0) {
    const firstFoul = audit.find(a => !a.valid)?.detail || "Complete a full supine (≤28°) → curl up to knees (≥46°) → supine (≤28°) cycle with knees bent (under 90°).";
    return {
      valid: false,
      value: null,
      unit: "reps",
      confidence: "RED",
      method: audit.length
        ? t(`REJECTED — 0/${audit.length} valid reps (Rule Foul)`, `अस्वीकृत — 0/${audit.length} मान्य सिट-अप (नियम उल्लंघन)`)
        : t("REJECTED — 0 complete sit-up cycles", "अस्वीकृत — 0 पूर्ण सिट-अप"),
      audit: audit.length ? audit : [{ label: "No valid reps", detail: firstFoul, valid: false }]
    };
  }

  return {
    valid: true,
    value: validReps,
    unit: "reps",
    confidence: "GREEN",
    method: `AI State Machine (${windowSec}s window) · ${validReps}/${audit.length} valid reps · Knee ${medKnee.toFixed(0)}° ✓`,
    audit
  };
}
