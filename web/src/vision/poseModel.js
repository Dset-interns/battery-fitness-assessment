// @ts-nocheck
// Loads the pose model and sets the points upright.
import { rig } from "../camera/rig.js";
import { t } from "../shared/i18n.js";
import { logEvent } from "../shared/log.js";
import { MODEL_MANIFEST } from "./modelManifest.js";
import { ModelError, fetchVerified } from "./modelVerify.js";
import { needsBodyMask, posesFor } from "./poseOptions.js";

// The pose-AI runtime and both models ship with the app (vendor/mediapipe/ and models/) and are used from there.
// There is no network fallback: a missing or altered file stops the pose tests with a message instead of fetching
// anything (offline requirement, Concept Note 7.1 and 7.3). Each model is checked against its pinned SHA-256
// (src/vision/modelManifest.js) before use.
export const VENDOR_BASE = new URL("vendor/mediapipe/", location.href).href;

export const APP_BASE = new URL("./", location.href).href;

// Settings of the pose model: one person, or two where a partner is expected (sit-ups, sit and reach; see
// posesFor), 0.55 confidence (empirical, see docs/MODEL_CARDS.md), and the body mask that the Height and Sit and
// Reach tests use to find the head top and the fingertip.
const POSE_OPTIONS = {
  runningMode: "VIDEO",
  numPoses: 2,
  minPoseDetectionConfidence: 0.55,
  minPosePresenceConfidence: 0.55,
  minTrackingConfidence: 0.55,
  outputSegmentationMasks: true,
};

// The body outline costs a lot of frame time (8 frames per second with it on, 24 with it off on the same phone and
// test), so the model is created with the outline only for the tests that read it (src/vision/poseOptions.js).
// Switching it on a running model (setOptions) disturbed the camera's frame-rate reading and blocked recording, so
// the model is created again, with the other setting, only when the assessor moves between a test that needs the
// outline and one that does not. The number of people is what costs the most (39 ms for 1 and 73 ms for 2 per
// frame on a test phone): only sit-ups and sit and reach look for a second person (src/vision/poseOptions.js).
export async function ensureMediaPipeLoaded(testKey) {
  const wantMask = needsBodyMask(testKey);
  const wantPoses = posesFor(testKey);
  if (rig.poseLandmarker && rig.poseMaskOn === wantMask && rig.poseCount === wantPoses) return rig.poseLandmarker;
  if (rig.poseLandmarker) {
    try {
      rig.poseLandmarker.close();
    } catch (e) {
      logEvent("warn", "POSE_CLOSE_FAILED", { message: String(e && e.message) });
    }
    rig.poseLandmarker = null;
  }
  let vision;
  try {
    vision = await import(VENDOR_BASE + "vision_bundle.mjs");
  } catch (e) {
    logEvent("error", "POSE_RUNTIME_MISSING", { message: String(e && e.message) });
    throw new ModelError(
      "MODEL_MISSING",
      t("The pose-AI files are missing. Reinstall the app.", "पोज़ AI फ़ाइलें नहीं मिलीं। ऐप दोबारा इंस्टॉल करें।"),
      String(e && e.message),
    );
  }
  const fileset = await vision.FilesetResolver.forVisionTasks(VENDOR_BASE + "wasm");
  const open = async (id, delegate) => {
    const m = MODEL_MANIFEST[id];
    const bytes = await fetchVerified(APP_BASE + m.file, m);
    return vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: bytes, delegate },
      ...POSE_OPTIONS,
      outputSegmentationMasks: wantMask,
      numPoses: wantPoses,
    });
  };
  // The full model on the GPU, then the lite model on the GPU, then the lite model on the CPU.
  let last = null;
  for (const [id, delegate] of [
    ["full", "GPU"],
    ["lite", "GPU"],
    ["lite", "CPU"],
  ]) {
    try {
      rig.poseLandmarker = await open(id, delegate);
      rig.poseDevice = { model: id, delegate };
      rig.poseMaskOn = wantMask;
      rig.poseCount = wantPoses;
      logEvent("info", "POSE_MODEL_READY", { model: id, delegate, mask: wantMask, poses: wantPoses });
      return rig.poseLandmarker;
    } catch (e) {
      if (e instanceof ModelError) {
        logEvent("error", "POSE_" + e.code, { model: id, detail: e.detail });
        throw e;
      } // a missing or altered file is never worked around
      last = e;
      logEvent("warn", "POSE_DELEGATE_FALLBACK", { model: id, delegate, message: String(e && e.message) });
    }
  }
  throw last;
}

// Map an image row from a camera pitched by `pitchDeg` (up = +) to the row a perfectly
// level camera would see. Uses the portrait/landscape 35mm-equivalent focal length.

// A hand-held phone moves a little during a recording and the whole picture moves with it. The jump tests compare
// positions taken at different moments (standing reach then jump reach; take-off then landing), so each recorded
// frame is put back on the first frame's grid using the shift measured from the picture itself (sprShift). An axis
// with too little texture to measure is left as it is. Pure function.
export function alignPose(rec, G, W, H, w, h) {
  if (!G) return rec;
  const dx = (G.x * W) / w;
  const dy = (G.y * H) / h;
  if (G.okx && dx)
    for (const k of ["toeX", "heelX", "toeLX", "toeRX", "heelLX", "heelRX", "hipX", "ankX", "tipX"])
      if (rec[k] != null && isFinite(rec[k])) rec[k] -= dx;
  if (G.oky && dy)
    for (const k of ["tipY", "shY", "hipY", "footY", "ankleMidY"]) if (rec[k] != null && isFinite(rec[k])) rec[k] -= dy;
  rec.camShift = { x: dx, y: dy };
  return rec;
}
