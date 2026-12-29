// @ts-nocheck
// One camera frame of the running tests: what moved in the picture, and who crosses the line.
import { frameSource as camSrcOf } from "../camera/camWorld.js";
import { t } from "../shared/i18n.js";
import { trackRefLoad } from "../storage/videoStore.js";
import { readTorsoX, warmFinishPose } from "../tests/shared/finishPose.js";
import { wantPose } from "../tests/shared/runFinish.js";
import { sprGray, sprMotion, sprShift } from "../vision/frameMotion.js";
import { linesOk } from "./declarations.js";
import { drawSprintLines, trackL } from "./trackLines.js";

const HUD_EVERY_MS = 400;

/** The box takes the camera's own shape: the picture is shown as the camera sees it. */
function fitBox(cap) {
  const wrap = document.querySelector(".cam-wrap");
  const w = cap.videoEl.videoWidth;
  const h = cap.videoEl.videoHeight;
  if (!wrap || wrap.dataset.ar === `${w}x${h}`) return;
  wrap.dataset.ar = `${w}x${h}`;
  wrap.style.aspectRatio = `${w} / ${h}`;
  wrap.style.maxHeight = "none";
}

/**
 * This picture in grey, laid on the reference picture (it travels with the lines: a phone moved between athletes
 * still finds them).
 */
function greyPicture(cap) {
  const cur = sprGray(camSrcOf(cap.videoEl), 0);
  if (!cap.sprRef || cap.sprRef.w !== cur.w || cap.sprRef.h !== cur.h)
    cap.sprRef = trackRefLoad(cap.test.key, cur.w, cur.h) || cur;
  cur.G = cap.sprRef === cur ? { x: 0, y: 0 } : sprShift(cap.sprRef, cur);
  cap.sprLast = cur;
  return cur;
}

/**
 * Near the finish line the pose is read on this frame too, so the clock can stop at the torso (C48). Elsewhere no
 * pose is run.
 */
function torsoAtFinish(cap, motion, cur, now) {
  if (!cap.torsoFinish || !cap.poseForFinish || !linesOk(cap)) return null;
  if (cap.isShuttle && cap.shuttleLengths < 3) return null;
  const L = trackL(cap);
  const lineX = cap.isShuttle ? L.startX : L.finishX;
  const dir = Math.sign(cap.isShuttle ? L.startX - L.finishX : L.finishX - L.startX);
  return wantPose(cap.recordedFrames, lineX, dir) ? readTorsoX(cap, motion.cx, cur, now) : null;
}

function recordMotion(cap, motion, cur, now, timeMs) {
  const rec = { postureOk: true, t: timeMs, ...motion };
  const tx = torsoAtFinish(cap, motion, cur, now);
  if (tx != null) rec.tx = tx;
  cap.recordedFrames.push(rec);
}

function lapsText(cap) {
  const seen = cap.enduranceLive.seen != null ? cap.enduranceLive.seen : 0;
  const laps = (trackL(cap) || {}).lapM === 200 ? 4 : 2;
  const stop = t("Recording stops 17 minutes after the start.", "रिकॉर्डिंग शुरू होने के 17 मिनट बाद रुकती है।");
  return `${t("Laps seen", "देखे गए चक्कर")}: ${seen} / ${laps}. ${stop}`;
}

function statusText(cap) {
  if (!linesOk(cap))
    return cap.isShuttle
      ? t("Set the start line and the far line.", "शुरुआती रेखा और दूर की रेखा तय करें।")
      : t("Set the start and finish lines.", "शुरुआती और फ़िनिश रेखा तय करें।");
  if (cap.isRecording)
    return cap.isEndurance && cap.enduranceLive
      ? lapsText(cap)
      : t("Recording. The athlete runs on “go”.", "रिकॉर्डिंग। “गो” पर एथलीट दौड़े।");
  return cap.isShuttle
    ? t(
        "Course ready. The athlete stands still behind the start line.",
        "कोर्स तैयार। एथलीट शुरुआती रेखा के पीछे स्थिर खड़ा हो।",
      )
    : t("Track ready. The athlete stands still behind the start line.", "ट्रैक तैयार। एथलीट शुरुआती रेखा के पीछे स्थिर खड़ा हो।");
}

function showStatus(cap, now) {
  if (now - cap.sprintLastHud <= HUD_EVERY_MS) return;
  cap.sprintLastHud = now;
  cap.hudFps.textContent = `${Math.round(cap.fps)} fps · ${t("MOTION TIMING", "मोशन टाइमिंग")}`;
  cap.hudMetric.style.display = "none"; // keep the track clear so the lines can be tapped and the athlete seen
  cap.hudLive.textContent = `${statusText(cap)} ${t("Only the athlete should move.", "केवल एथलीट हिले।")}`;
}

/** @param {any} cap @param {{W: number, H: number, now: number, tFrame: number}} at */
export function motionFrame(cap, { W, H, now, tFrame }) {
  fitBox(cap);
  const cur = greyPicture(cap);
  const motion = sprMotion(cap.sprintPrev, cur, 22, cap.sprRef);
  cap.sprintPrev = cur;
  if (motion && cap.isRecording) recordMotion(cap, motion, cur, now, tFrame);
  if (cap.torsoFinish && !cap.isRecording) warmFinishPose(cap, now);
  drawSprintLines(cap, W, H, motion && motion.cx);
  showStatus(cap, now);
}
