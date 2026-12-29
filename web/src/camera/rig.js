// @ts-nocheck
// The changing values the camera, the scale and the tests share while a camera is open.
import { TUNE_KEY, readTuning } from "../app/tuning.js";
import { errText, logOnce } from "../shared/log.js";

// =========================================================================
// Geometry & Pose Helpers (33 MediaPipe Landmarks + Segmentation Mask)
// Implements the 4-Rung Measurement Ladder + Joint-Ratio Offset Regression
// =========================================================================
/** The camera, the pose model and the running averages: one set for the whole app, whichever test is on screen. */
export const rig = {
  mediaStream: null,
  captureTimer: null,
  sitTimers: [],
  captureElapsed: 0,
  facingMode: "environment",
  poseLandmarker: null,
  poseDevice: null,
  loopT0: null,
  loopMsAvg: null,
  poseMsAvg: null,
  animFrameId: null,
  captureToken: 0,
  lastMpTimestampMs: 0,
  lmSmoother: null,
  deviceTilt: null,
  tiltListenerOn: false,
  poseMaskOn: true,
  poseCount: 2,
  _stopExposureGuard: () => {},
  TUNE: (() => {
    try {
      return readTuning(localStorage.getItem(TUNE_KEY));
    } catch (e) {
      logOnce("warn", "TUNING_READ_FAILED", { message: errText(e) });
      return readTuning(null);
    }
  })(),
  _floorLine: null,
};
