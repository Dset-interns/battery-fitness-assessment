// Standing vertical jump, one frame: what the pose gives (feet, hips, shoulders, the raised fingertip, side-on)
// and the line shown on the screen. Moved from evalJump in web/index.html with nothing changed. Pure:
// body points in, numbers and words out.
import { P, angleDeg, dist2D, vis } from "../../shared/geometry.js";
import { fail } from "../../shared/result.js";
import { isSideOn } from "./measure.js";

/** @typedef {{x: number, y: number}} Pt */
const mid = (/** @type {Pt} */ a, /** @type {Pt} */ b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * @param {import("../../shared/types.js").Landmark[]} lm
 * @param {number} W @param {number} H  the picture's size in pixels
 * @param {(en: string, hi: string) => string} t  the page's language choice
 * @returns {Record<string, any>}
 */
export function jumpFrame(lm, W, H, t) {
  for (const i of [11, 12, 23, 24, 25, 26, 27, 28]) {
    if (!vis(lm, i, 0.45)) {
      return fail(
        t("Full body needed", "पूरा शरीर चाहिए"),
        t("Shoulders, hips, knees and ankles must stay clearly in frame.", "कंधे, कूल्हे, घुटने और टखने फ्रेम में रहें।"),
        { gate: "GATE_FULL_BODY" },
      );
    }
  }
  const p = (/** @type {number} */ i) => P(lm, i, W, H);
  const shMid = mid(p(11), p(12));
  const hipMid = mid(p(23), p(24));
  // Use consistent ankle landmarks (27, 28) — NEVER switch dynamically between toes (31,32) and ankles (27,28),
  // because toe visibility flickering across frames causes a false ~7 cm vertical jump when standing still!
  // Using Math.max(p(27).y, p(28).y) ensures BOTH ankles must leave the ground for footY to rise.
  const footY = Math.max(p(27).y, p(28).y);
  const ankleMidX = 0.5 * (p(27).x + p(28).x);
  const ankleMidY = 0.5 * (p(27).y + p(28).y);
  const kneeDeg = Math.min(angleDeg(p(23), p(25), p(27)), angleDeg(p(24), p(26), p(28)));
  // Handbook Test 4: the score is jump reach minus standing reach, both read at the fingertip of the
  // dominant (raised) arm. Track the highest visible index fingertip whose arm is fully raised above the head.
  // The same landmark is used for both readings, so any constant offset to the true middle fingertip cancels.
  const shToAnkPx = Math.max(H * 0.22, ankleMidY - shMid.y);
  let tipY = null;
  let tipX = null;
  let elbowSeen = false;
  for (const [shI, elI, wrI, ixI] of [
    [11, 13, 15, 19],
    [12, 14, 16, 20],
  ]) {
    if (!vis(lm, wrI, 0.4) || !vis(lm, ixI, 0.4)) continue;
    const sh = p(shI);
    const wr = p(wrI);
    const tp = p(ixI);
    const raised = wr.y < sh.y - 0.22 * shToAnkPx;
    // A hidden elbow still lets the arm be read (the score needs the fingertip), but it is flagged: the scorer
    // cannot call the arm stretched from a hidden elbow, so it caps the result at amber with VJ_ARM_NOT_VERIFIED
    // (KHOJ Test 4: "stretched completely above the head").
    const seen = vis(lm, elI, 0.4);
    const straight = !seen || angleDeg(sh, p(elI), wr) >= 145;
    if (raised && straight && (tipY === null || tp.y < tipY)) {
      tipY = tp.y;
      tipX = tp.x;
      elbowSeen = seen;
    }
  }
  const armUp = tipY !== null;
  // Heels down at the standing reach (KHOJ Test 4: "without raising heels"): how far each heel is above its toe,
  // in pixels (a difference, so a moved phone does not change it). Both legs seen: the smaller, so one flickering
  // landmark does not flag a raised heel; none seen: null.
  const heelAbove = [
    [29, 31],
    [30, 32],
  ]
    .filter(([h, f]) => vis(lm, h, 0.4) && vis(lm, f, 0.4))
    .map(([h, f]) => p(f).y - p(h).y);
  const heelRaisePx = heelAbove.length ? Math.min(...heelAbove) : null;
  // Side-on to the wall: seen from the side the two shoulders are one behind the other, so their horizontal gap is
  // small next to the torso
  const shoulderRatio = Math.abs(p(11).x - p(12).x) / Math.max(1, dist2D(shMid, hipMid));
  return {
    postureOk: true,
    tipY,
    tipX,
    armUp,
    elbowSeen,
    heelRaisePx,
    shoulderRatio,
    sideOn: isSideOn(shoulderRatio),
    shY: shMid.y,
    hipX: hipMid.x,
    hipY: hipMid.y,
    ankX: ankleMidX,
    footY,
    ankleMidY,
    kneeDeg,
    hipToFootPx: Math.max(H * 0.12, ankleMidY - hipMid.y),
    shToFootPx: Math.max(H * 0.22, ankleMidY - shMid.y),
    liveMetric:
      (isSideOn(shoulderRatio) ? "" : `⚠ ${t("Turn side-on to the wall", "दीवार के बगल में मुड़ें")} · `) +
      (armUp
        ? `${t("Arm up ✓ — hold 1 s with heels down, then jump", "हाथ ऊपर ✓ — एड़ियाँ ज़मीन पर 1 सेकंड रुकें, फिर कूदें")}`
        : `${t("Raise your dominant arm fully above your head", "प्रमुख हाथ को सिर के ऊपर पूरा उठाएँ")}`),
    reason: t(
      "Side-on to the wall: raise the arm and hold 1 s (standing reach), then jump straight up and reach as high as you can.",
      "दीवार के बगल में: हाथ ऊपर उठाकर 1 सेकंड रुकें (स्टैंडिंग रीच), फिर सीधा कूदकर जितना ऊँचा हो सके पहुँचें।",
    ),
  };
}
