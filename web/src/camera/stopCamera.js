// @ts-nocheck
// Switches the camera, the microphone and the timers of a recording off.
import { faintSearch } from "../tests/height/evaluate.js";
import { rig } from "./rig.js";

export function stopCamera() {
  faintSearch.stop();
  rig._stopExposureGuard();
  rig.captureToken++;
  if (rig.captureTimer) {
    clearInterval(rig.captureTimer);
    rig.captureTimer = null;
  }
  rig.sitTimers.forEach(clearTimeout);
  rig.sitTimers = [];
  if (rig.animFrameId) {
    cancelAnimationFrame(rig.animFrameId);
    rig.animFrameId = null;
  }
  if (rig.mediaStream) {
    rig.mediaStream.getTracks().forEach(tr => tr.stop());
    rig.mediaStream = null;
  }
}
