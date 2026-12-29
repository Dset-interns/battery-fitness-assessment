// @ts-nocheck
// Everything that happens for one camera frame.
import { frameSize as camFrameSize, frameSource as camSrcOf } from "../camera/camWorld.js";
import { rig } from "../camera/rig.js";
import { phoneLevel } from "../camera/tilt.js";
import { liveA4Look } from "../tests/height/liveSheet.js";
import { lookDue } from "../tests/vertical-jump/run.js";
import { sheetMoving } from "../ui/parts/bottomSheet.js";
import { drawCalibOverlay } from "./drawing.js";
import { seg } from "./evaluateFrame.js";
import { motionFrame } from "./motionFrame.js";
import { personFrame } from "./personFrame.js";
import { checkCameraMoved, refreshCalStatus, syncTurn } from "./scale.js";
import { schedule } from "./stream.js";

/** The camera has given a picture that was not looked at yet, and there is something to read it with. */
function newPicture(cap) {
  const fresh = cap.useRVFC || cap.videoEl.currentTime !== cap.lastVideoTime;
  return cap.videoEl.readyState >= 2 && (rig.poseLandmarker || cap.isSprint) && fresh && cap.videoEl.videoWidth;
}

function takeSize(cap, W, H) {
  if (W === cap.frameW && H === cap.frameH) return;
  cap.frameW = W;
  cap.frameH = H;
  cap.canvasEl.width = W;
  cap.canvasEl.height = H;
  refreshCalStatus(cap);
}

/**
 * Ball throw: the athlete is small in this picture, so the model gets the part around them
 * (src/camera/athleteCrop.js).
 */
function detectInCrop(cap, W, H, now, tsMs) {
  const q = rig.poseLandmarker.detectForVideo(cap.tgCrop.view(camSrcOf(cap.videoEl), W, H), tsMs);
  const span = (/** @type {any[]} */ p) => Math.max(...p.map(v => v.y)) - Math.min(...p.map(v => v.y));
  const tallest = (q.landmarks || []).slice().sort((a, b) => span(b) - span(a))[0] || null;
  const one = cap.tgCrop.took(tallest, W, H, now);
  return { landmarks: one ? [one] : [], segmentationMasks: q.segmentationMasks || [] };
}

/** Height keeps some of the pictures it measures, so the lines can be drawn on them. */
function pictureToRead(cap, now) {
  const keep = cap.test.key === "height" && cap.isRecording && cap.ready.phase === "go" && cap.shots.due(now);
  const picture = camSrcOf(cap.videoEl);
  return keep ? cap.shots.grab(picture, cap.frameW, cap.frameH, now) : picture;
}

/** The pose model looks at the picture. null when it failed. */
function detectPose(cap, { W, H, now }) {
  const tsMs = Math.max(rig.lastMpTimestampMs + 1, Math.round(now));
  rig.lastMpTimestampMs = tsMs;
  try {
    const poseT0 = performance.now();
    const res = cap.isBall
      ? detectInCrop(cap, W, H, now, tsMs)
      : rig.poseLandmarker.detectForVideo(pictureToRead(cap, now), tsMs);
    const poseMs = performance.now() - poseT0;
    rig.poseMsAvg = rig.poseMsAvg === null ? poseMs : 0.9 * rig.poseMsAvg + 0.1 * poseMs;
    return res;
  } catch (err) {
    cap.hudLive.textContent = `Pose AI error: ${err?.message || err}`;
    return null;
  }
}

function readPicture(cap, now, meta) {
  cap.lastVideoTime = cap.videoEl.currentTime;
  // the phone's work goes to the recording; every frame is measured afterwards
  if (cap.test.key === "vertical_jump" && cap.isRecording && !lookDue(cap.run, now)) return;
  if (!cap.isRecording && !cap.analysing) syncTurn(cap);
  const { w: W, h: H } = camFrameSize(cap.videoEl);
  takeSize(cap, W, H);
  cap.ctx.clearRect(0, 0, W, H);
  const lvl = phoneLevel();
  cap.hudTilt.textContent = lvl.known ? `${lvl.ok ? "✅" : "⚠️"} ${lvl.text}` : lvl.text;
  const at = { W, H, now, tFrame: meta && meta.mediaTime ? meta.mediaTime * 1000 : now };
  if (cap.isSprint) return motionFrame(cap, at);
  if (cap.supportsCalib && !cap.isRecording && now - cap.moveCheckAt > 1000) {
    cap.moveCheckAt = now;
    checkCameraMoved(cap);
  }
  const res = detectPose(cap, at);
  if (res) personFrame(cap, res, at);
  const tC = performance.now();
  drawCalibOverlay(cap);
  seg("calib", tC);
}

function look(cap, meta) {
  const now = performance.now();
  if (!cap.isRecording && sheetMoving()) {
    cap.lastFrameTime = now; // the set-up sheet is being moved: nothing else on this frame (never while recording)
    return;
  }
  rig.loopT0 = now;
  if (cap.isRecording && cap.take) cap.take.frame(now); // a gap in these times is a break in the take
  liveA4Look(cap, now);
  if (cap.hsUi) cap.hsUi.refresh();
  const dt = (now - cap.lastFrameTime) / 1000;
  cap.lastFrameTime = now;
  if (dt > 0 && dt < 1) cap.fps = 0.9 * cap.fps + 0.1 * (1 / dt);
  if (newPicture(cap)) readPicture(cap, now, meta);
}

export function onFrame(cap, nowArg, meta) {
  if (cap.token !== rig.captureToken) return;
  if (!cap.analysing) look(cap, meta); // while the recording is being read again, the live pass waits
  schedule(cap);
}
