// @ts-nocheck
// Reads where the torso is near the finish line of a run.
import { frameSource as camSrcOf } from "../../camera/camWorld.js";
import { POSE_WARM_EVERY_MS } from "./frozenPicture.js";
import { rig } from "../../camera/rig.js";
import { logEvent } from "../../shared/log.js";
import { pickAthleteByMotion, torsoMidX } from "./runFinish.js";

export function readTorsoX(cap, cx, cur, now) {
  const people = finishPeople(cap, now);
  if (!people) return null;
  const i = pickAthleteByMotion(people, cx);
  if (i < 0) return null;
  const x = torsoMidX(people[i]);
  return x == null ? null : x - (cur.G ? cur.G.x / cur.w : 0);
}

// The first run of the model can hold the page for seconds, and in a take that hid the finish (a browser run saved
// 16.30 s for a true 4.45 s). So it runs between takes, never in one: once per POSE_WARM_EVERY_MS until it has
// seen a person, because only then its landmark part has run too.
export function warmFinishPose(cap, now) {
  if (!cap.finishPoseLoaded || cap.finishPoseSawPerson || now - cap.finishPoseWarmAt < POSE_WARM_EVERY_MS) return;
  const people = finishPeople(cap, now);
  cap.finishPoseWarmAt = performance.now();
  if (!people) return;
  if (!cap.poseForFinish) {
    cap.poseForFinish = true;
    rig.poseMsAvg = null;
  } // the first run is no measure of the later ones
  cap.finishPoseSawPerson = people.length > 0;
}

// Everybody the pose model finds on the current video frame, or null when it failed.
function finishPeople(cap, now) {
  const tsMs = Math.max(rig.lastMpTimestampMs + 1, Math.round(now));
  rig.lastMpTimestampMs = tsMs;
  let res = null;
  try {
    const t0 = performance.now();
    res = rig.poseLandmarker.detectForVideo(camSrcOf(cap.videoEl), tsMs);
    const ms = performance.now() - t0;
    rig.poseMsAvg = rig.poseMsAvg === null ? ms : 0.9 * rig.poseMsAvg + 0.1 * ms;
  } catch (err) {
    if (!cap.poseFrameWarned) {
      cap.poseFrameWarned = true;
      logEvent("warn", "POSE_FINISH_FRAME_FAILED", { message: String(err && err.message) });
    }
    return null;
  }
  if (!res) return null;
  for (const m of res.segmentationMasks || []) {
    try {
      m.close();
    } catch (err) {
      logEvent("warn", "POSE_MASK_CLOSE_FAILED", { message: String(err && err.message) });
    }
  }
  return res.landmarks || [];
}
