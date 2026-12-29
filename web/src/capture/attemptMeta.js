// @ts-nocheck
// The numbers kept with an attempt, so that a result can be judged later: which code ran, frame rate, camera, model.
import { BUILD_ID } from "../app/buildId.js";
import { turn as camTurnNow } from "../camera/camWorld.js";
import { rig } from "../camera/rig.js";
import { getAthleteRefHeightCm } from "../tests/shared/athleteHeight.js";
import { camMove } from "../tests/shared/motionTiming.js";
import { jumpTrace } from "../tests/vertical-jump/trace.js";
import { segMs } from "./evaluateFrame.js";

const whole = v => (v === null ? null : Math.round(v));
const tenth = v => (v === null ? null : Math.round(v * 10) / 10);

/** What every attempt keeps. */
function basicMeta(cap, { clipSec, fpsSeen, tier }) {
  return {
    build: BUILD_ID,
    fps: Math.round(cap.fps),
    frames: cap.recordedFrames.length,
    usableFrames: cap.recordedFrames.filter(f => f.postureOk).length,
    clipSec: tenth(clipSec),
    fpsEffective: tenth(fpsSeen),
    tier,
    poseMs: whole(rig.poseMsAvg),
    camW: cap.vq.width,
    camH: cap.vq.height,
    camFps: tenth(cap.vq.fps),
    maskOn: rig.poseMaskOn,
    poses: rig.poseCount,
    loopMs: whole(rig.loopMsAvg),
    segMs: Object.fromEntries(Object.entries(segMs).map(([k, v]) => [k, whole(v)])),
    model: rig.poseDevice ? rig.poseDevice.model : null,
    delegate: rig.poseDevice ? rig.poseDevice.delegate : null,
  };
}

/** Height: which plane was off, for comparing recordings later. */
function planesMeta(q) {
  const n = (/** @type {any} */ v, d = 1) =>
    typeof v === "number" && Number.isFinite(v) ? Number(v.toFixed(d)) : null;
  return {
    pitchUp: n(q.pitchUp, 2),
    roll: n(q.roll, 2),
    refPx: n(q.refPx),
    corners: q.corners ? q.corners.map(c => [n(c.x), n(c.y)]) : null,
    topY: n(q.topY, 0),
    soleY: n(q.groundY, 0),
    noseY: n(q.noseY, 0),
    headNod: n(q.headNod),
    plainCm: n(q.plainCm),
    tiltCm: n(q.tiltCm),
    wallCm: n(q.wallCm),
    groundFrom: q.groundFrom,
    yaw: n(q.yaw),
    cm: n(q.cm),
  };
}

/**
 * Camera movement of every attempt, accepted ones too, for the calibration tables (export only, no rule reads it):
 * the sway of the motion centre in percent (timed tests, the same camMove the HAND_HELD rule uses) and the largest
 * shift of the picture against the first frame in pixels (pose tests).
 */
function cameraMovement(frames) {
  const meta = {};
  const usable = frames.filter(f => f.postureOk);
  if (usable.some(f => f.gx != null && isFinite(f.gx))) meta.camPct = Math.round(camMove(usable) * 100) / 100;
  let shiftMax = null;
  for (const f of frames) {
    if (!f.camShift) continue;
    const d = Math.hypot(f.camShift.x, f.camShift.y);
    if (isFinite(d) && (shiftMax === null || d > shiftMax)) shiftMax = d;
  }
  if (shiftMax !== null) meta.camShiftMaxPx = tenth(shiftMax);
  return meta;
}

/** Which step of the live guide the athlete was in, and when (ms), for tracing a stall, a walk-up or a missed jump. */
function guideSteps(cap) {
  if (cap.rr) return cap.rr.log.slice(0, 10);
  if (cap.isBroad || cap.isBall) return cap.bgPhases.slice(0, 60);
  return cap.test.key === "vertical_jump" ? cap.run.phases.slice(0, 60) : null;
}

/**
 * @param {any} cap
 * @param {{clipSec: number, fpsSeen: number|null, tier: string, analysisNote: any, calibUsed: any}} o
 */
export function attemptMeta(cap, o) {
  const meta = basicMeta(cap, o);
  if (cap.test.key === "height" && cap._planes) meta.planes = planesMeta(cap._planes);
  if (cap.sitUi && cap.sitUi.goMs !== null) meta.goMs = Math.round(cap.sitUi.goMs);
  Object.assign(meta, cameraMovement(cap.recordedFrames));
  if (o.analysisNote) meta.analysis = o.analysisNote;
  const guide = guideSteps(cap);
  if (guide) meta.guide = guide;
  meta.turn = camTurnNow(); // the quarter turn the frames were read with (the saved video is as the camera saw it)
  // for tracing a rejection
  if (cap.test.key === "vertical_jump")
    meta.why = jumpTrace(cap.recordedFrames, o.calibUsed, getAthleteRefHeightCm(cap.athlete));
  if (cap.frameW > 0 && cap.frameH > 0) {
    meta.camFrameW = cap.frameW; // the analysis picture the shift is in
    meta.camFrameH = cap.frameH;
  }
  return meta;
}
