// @ts-nocheck
// Broad jump: one live camera frame.
import { P, angleDeg, dist2D, sideChain, vis } from "../../shared/geometry.js";
import { t } from "../../shared/i18n.js";
import { fail } from "../../shared/result.js";
import { mid } from "../../vision/bodyMask.js";
import { crownOffsetPx as bodyCrownOffsetPx } from "../../vision/bodyScale.js";
import { maskTopInBand, selectVertex, vertexSearchWindow } from "../../vision/heightVertex.js";

// Handbook Test 9: the angle at the knees is under 90 degrees. Pose estimation from the side is good to about 10
// degrees, so the limit used is 100. One constant, used by the live check, the setup check and the per-rep check.

// TEST 5 — STANDING BROAD JUMP (Side-Profile Horizontal Two-Foot Jump: Take-Off Toe to Nearest Landing Heel)
export function evalBroadJump(lm, mask, W, H, calib, athlete) {
  const s = sideChain(lm);
  for (const i of [s.sh, s.hip, s.kn, s.an]) {
    if (!vis(lm, i, 0.4)) {
      return fail(
        t("Full body side profile needed", "पूरा शरीर बगल से दिखना चाहिए"),
        t(
          "Stand sideways (90° side profile) so shoulder, hip, knee and ankle stay clearly inside the frame.",
          "कैमरे के सामने बगल से (90° साइड प्रोफ़ाइल) खड़े हों ताकि कंधा, कूल्हा, घुटना और टखना साफ़ दिखें।",
        ),
        { gate: "GATE_FULL_BODY_SIDE" },
      );
    }
  }
  const p = i => P(lm, i, W, H);
  const bothSh = vis(lm, 11, 0.35) && vis(lm, 12, 0.35);
  const bothHip = vis(lm, 23, 0.35) && vis(lm, 24, 0.35);
  const bothAnk = vis(lm, 27, 0.35) && vis(lm, 28, 0.35);

  const shMid = bothSh ? mid(p(11), p(12)) : p(s.sh);
  const hipMid = bothHip ? mid(p(23), p(24)) : p(s.hip);
  const ankleMidX = bothAnk ? 0.5 * (p(27).x + p(28).x) : p(s.an).x;
  const ankleMidY = bothAnk ? 0.5 * (p(27).y + p(28).y) : p(s.an).y;
  const footY = bothAnk ? Math.max(p(27).y, p(28).y) : p(s.an).y;
  const ankleSpreadX = bothAnk ? Math.abs(p(27).x - p(28).x) : 0;
  const torsoPx = Math.max(H * 0.08, dist2D(shMid, hipMid));
  // The athlete's height in pixels, for the body scale (src/vision/bodyScale.js), read the same way as the Height
  // test: the top of the head from the person mask (or the crown estimate above the eyes), the sole from the heels
  // plus 2 percent of the head-and-neck.
  const eyeIds = [2, 5].filter(i => vis(lm, i, 0.35));
  const headSeen = eyeIds.length > 0 || vis(lm, 0, 0.35);
  let staturePx = null;
  let headRowY = null;
  let soleRowY = null;
  if (headSeen) {
    const eyeY = eyeIds.length ? eyeIds.reduce((a, i) => a + p(i).y, 0) / eyeIds.length : p(0).y;
    const headNeckPx = Math.max(H * 0.025, shMid.y - eyeY);
    const crown = bodyCrownOffsetPx({ eyeY, shY: shMid.y, ankY: ankleMidY, torsoPx, H });
    let maskTopY = null;
    if (mask) {
      const headIds = [0, 2, 5, 7, 8].filter(i => vis(lm, i, 0.35));
      const cx = headIds.reduce((a, i) => a + p(i).x, 0) / headIds.length;
      const win = vertexSearchWindow(eyeY, crown);
      maskTopY = maskTopInBand(mask, W, H, cx, Math.max(W * 0.022, 0.55 * headNeckPx), win.yStart, win.yEnd);
    }
    const { vertexY } = selectVertex({ eyeY, crownOffsetPx: crown, maskTopY });
    const heels = [29, 30].filter(i => vis(lm, i, 0.35));
    const soleY = heels.length
      ? heels.reduce((a, i) => a + p(i).y, 0) / heels.length + 0.02 * headNeckPx
      : ankleMidY + 0.1 * headNeckPx;
    if (vertexY > H * 0.008 && soleY < H - 1) {
      staturePx = soleY - vertexY;
      headRowY = vertexY;
      soleRowY = soleY;
    }
  }

  // Gate 1: Reject sitting or lying down during Broad Jump
  if (ankleMidY - hipMid.y < 0.55 * torsoPx) {
    return fail(
      t("🚫 FOUL: Seated/Lying — Stand Upright!", "🚫 फाउल: बैठे/लेटे हैं — सीधे खड़े हों!"),
      t(
        "Standing Broad Jump starts from an upright two-foot standing posture.",
        "स्टैंडिंग ब्रॉड जंप सीधे खड़े होकर दोनों पैरों से किया जाता है।",
      ),
      { gate: "GATE_BJ_NOT_UPRIGHT", isWrongExercise: true },
    );
  }

  // Gate 2: Side-Profile Gate — Reject facing the camera directly!
  // Because a 2D camera measures horizontal jump distance across the screen (left <-> right),
  // facing the camera (where shoulder width and hip width are wide horizontally) MUST be blocked!
  const shWidthPx = bothSh ? Math.abs(p(11).x - p(12).x) : 0;
  const hipWidthPx = bothHip ? Math.abs(p(23).x - p(24).x) : 0;
  if (shWidthPx > 0.46 * torsoPx && hipWidthPx > 0.28 * torsoPx) {
    return fail(
      t("🚫 Turn Sideways (Side Profile Required)!", "🚫 बगल की ओर मुड़ें (साइड प्रोफ़ाइल आवश्यक)!"),
      t(
        "You are facing the camera! Turn 90° sideways so you jump across the screen (left-to-right or right-to-left).",
        "आप कैमरे की ओर मुँह करके खड़े हैं! 90° बगल की ओर मुड़ें ताकि आप स्क्रीन के एक तरफ़ से दूसरी तरफ़ कूद सकें।",
      ),
      { gate: "GATE_TURN_SIDEWAYS" },
    );
  }

  const nearLegPx = dist2D(p(s.hip), p(s.kn)) + dist2D(p(s.kn), p(s.an));
  const legL =
    vis(lm, 23, 0.35) && vis(lm, 25, 0.35) && vis(lm, 27, 0.35)
      ? dist2D(p(23), p(25)) + dist2D(p(25), p(27))
      : nearLegPx;
  const legR =
    vis(lm, 24, 0.35) && vis(lm, 26, 0.35) && vis(lm, 28, 0.35)
      ? dist2D(p(24), p(26)) + dist2D(p(26), p(28))
      : nearLegPx;
  const legLengthPx = Math.max(H * 0.14, 0.5 * (legL + legR));
  const kneeDeg = angleDeg(p(s.hip), p(s.kn), p(s.an));

  // Track toe and heel X coordinates for SAI Handbook Test V (take-off toe line to nearest landing heel):
  const hasToes = vis(lm, s.ft, 0.35) || vis(lm, 31, 0.35) || vis(lm, 32, 0.35);
  const toeX = vis(lm, s.ft, 0.35) ? p(s.ft).x : vis(lm, 31, 0.35) ? p(31).x : vis(lm, 32, 0.35) ? p(32).x : ankleMidX;
  const hasHeels = vis(lm, s.heel, 0.35) || vis(lm, 29, 0.35) || vis(lm, 30, 0.35);
  const heelX = vis(lm, s.heel, 0.35)
    ? p(s.heel).x
    : vis(lm, 29, 0.35)
      ? p(29).x
      : vis(lm, 30, 0.35)
        ? p(30).x
        : ankleMidX;

  return {
    postureOk: true,
    shX: shMid.x,
    shY: shMid.y,
    hipX: hipMid.x,
    hipY: hipMid.y,
    ankX: ankleMidX,
    toeX,
    heelX,
    // Both feet, so landing can use the rear-most heel ("back of the heels", Handbook Test V)
    toeLX: vis(lm, 31, 0.35) ? p(31).x : toeX,
    toeRX: vis(lm, 32, 0.35) ? p(32).x : toeX,
    // Per foot: was the toe read, its depth (pose z, smaller = nearer the camera) and how well it was seen. The
    // camera-side foot is chosen once per attempt from these (nearToeAtTakeOff in src/tests/broad-jump/measure.js); the
    // foul is judged on its toe alone.
    toeLSeen: vis(lm, 31, 0.35),
    toeRSeen: vis(lm, 32, 0.35),
    footZL: Number.isFinite(lm[31]?.z) ? lm[31].z : null,
    footZR: Number.isFinite(lm[32]?.z) ? lm[32].z : null,
    footVisL: lm[31]?.visibility ?? null,
    footVisR: lm[32]?.visibility ?? null,
    heelLX: vis(lm, 29, 0.35) ? p(29).x : heelX,
    heelRX: vis(lm, 30, 0.35) ? p(30).x : heelX,
    hasToes,
    hasHeels,
    ankleMidY,
    footY,
    ankleSpreadX,
    legLengthPx,
    torsoPx,
    kneeDeg,
    staturePx,
    headY: headRowY,
    // the rows of the top of the head and the sole (px), for the body scale on the ground plane
    // (src/vision/groundPlane.js)
    soleY: soleRowY,
    // the lowest heel or toe point seen (px): where the feet touch the ground, for the ground line before the jump
    // (src/core/groundRow.js)
    groundY: (() => {
      const ys = [29, 30, 31, 32].filter(i => vis(lm, i, 0.35)).map(i => p(i).y);
      return ys.length ? Math.max(...ys) : null;
    })(),
    liveMetric: `✅ ${t("Side Profile OK", "साइड प्रोफ़ाइल सही")} · ${t("Knee", "घुटना")} ${kneeDeg.toFixed(0)}°`,
    reason: t(
      "Stand sideways ~1s on both feet, jump forward across the screen, and land on both feet.",
      "~1 सेकंड दोनों पैरों पर बगल से स्थिर खड़े रहें, फिर स्क्रीन के पार आगे कूदें और दोनों पैरों पर उतरें।",
    ),
  };
}
