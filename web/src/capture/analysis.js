// @ts-nocheck
// The pose model for reading a clip, and the waiting screen while it is read.
import { state } from "../app/state.js";
import { tellBars } from "../app/systemBars.js";
import { logEvent } from "../shared/log.js";
import { busyHtml, busyWords } from "../ui/parts/busyScreen.js";
import { MODEL_MANIFEST } from "../vision/modelManifest.js";
import { ModelError, fetchVerified } from "../vision/modelVerify.js";
import { APP_BASE, VENDOR_BASE } from "../vision/poseModel.js";

export async function openAnalysisPose(cap, o = { masks: false, poses: 1 }) {
  const vision = await import(VENDOR_BASE + "vision_bundle.mjs");
  const fileset = await vision.FilesetResolver.forVisionTasks(VENDOR_BASE + "wasm");
  for (const [id, delegate] of [
    ["full", "GPU"],
    ["lite", "GPU"],
    ["lite", "CPU"],
  ]) {
    try {
      const m = MODEL_MANIFEST[id];
      const bytes = await fetchVerified(APP_BASE + m.file, m);
      // Lower confidence limits than the live pass (0.55), so a side-on body, with the far side half hidden, is
      // kept rather than lost between frames. Provisional.
      return await vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer: bytes, delegate },
        runningMode: o.mode || "VIDEO",
        numPoses: o.poses,
        minPoseDetectionConfidence: 0.4,
        minPosePresenceConfidence: 0.4,
        minTrackingConfidence: 0.4,
        outputSegmentationMasks: o.masks,
      });
    } catch (e) {
      if (e instanceof ModelError) throw e;
      logEvent("warn", "ANALYSIS_POSE_FALLBACK", { model: id, delegate, message: String(e && e.message) });
    }
  }
  throw new Error("no pose model could be opened");
}

// The page shown while a recording is read again. One loading screen from the end of the recording until the
// result page is there: the camera is not seen again in between (user, 27 Dec 2026). step: what it says; the bar
// only while measuring.
export function busyBox(cap, /** @type {"measure"|"save"} */ step) {
  const up = document.getElementById("jgBusy");
  if (up) {
    const w = document.getElementById("jgBusyWhat");
    const far = document.getElementById("jgBusyFar");
    if (w) w.textContent = busyWords(state.lang, step);
    if (far) far.style.visibility = step === "measure" ? "visible" : "hidden";
    return;
  }
  const box = document.createElement("div");
  box.className = "bz";
  box.id = "jgBusy";
  box.innerHTML = busyHtml(state.lang);
  document.body.appendChild(box);
  tellBars();
  busyBox(cap, step);
}

export function busyShare(cap, /** @type {number} */ p) {
  const n = document.getElementById("jgBusyN");
  if (n) n.textContent = Math.round(p * 100) + " %";
  const b = document.getElementById("jgBusyBar");
  if (b) b.style.transform = `scaleX(${p})`;
}
