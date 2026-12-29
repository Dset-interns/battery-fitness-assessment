// @ts-nocheck
// Opens the camera and asks for the next frame.
import { render } from "../app/render.js";
import { state } from "../app/state.js";
import { VW } from "../app/view.js";
import { startExposureGuard } from "../camera/exposureGuard.js";
import { rig } from "../camera/rig.js";
import { stopCamera } from "../camera/stopCamera.js";
import { checkCameraSource } from "../integrity/cameraSource.js";
import { t } from "../shared/i18n.js";
import { errText, logEvent, logOnce } from "../shared/log.js";
import { ModelError } from "../vision/modelVerify.js";
import { ensureMediaPipeLoaded } from "../vision/poseModel.js";
import { onFrame } from "./onFrame.js";
import { readVideoQuality } from "./videoCheck.js";

export function prepareFrames(cap) {
  cap.token = 0;
  cap.lastFrameTime = performance.now();
  cap.lastVideoTime = -1;
  cap.useRVFC = "requestVideoFrameCallback" in HTMLVideoElement.prototype;

  cap.latestLiveEv = null;
  cap.glH = document.getElementById("glH");
}

// Keeps 30 frames a second in a dim room (src/camera/exposureGuard.js); it can be switched off in the debug settings.
export function guardExposure(cap) {
  rig._stopExposureGuard();
  rig._stopExposureGuard = rig.TUNE.exposureGuard
    ? startExposureGuard(rig.mediaStream, cap.videoEl, logEvent)
    : () => {};
}

export async function startStream(cap) {
  stopCamera();
  cap.token = rig.captureToken;
  // this start's own number: the camera switched or closed meanwhile makes a newer one, and this one then gives up
  // quietly
  const mine = rig.captureToken;
  let got = /** @type {MediaStream|null} */ (null);
  try {
    const wantFps = cap.isBall || (cap.isSprint && !cap.isEndurance) ? 60 : 30;
    // 30 fps is asked for as a floor first (min), so a phone that can do it does not settle for a lower rate it
    // also offers; if the camera refuses that, the old plain request is used. 30 fps exactly (min and max) where
    // 30 is wanted: on Android this keeps the camera from slowing its frames in a dim room (23 Dec 2026, the A001
    // fell to 25 fps)
    const camWant =
      cap.test.key === "sit_and_reach"
        ? { width: { ideal: 1920 }, height: { ideal: 1080 } }
        : // the reach is read from still pictures: the sharper the better
          { width: { ideal: 1280 }, height: { ideal: 720 } };
    try {
      got = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: rig.facingMode,
          ...camWant,
          frameRate: wantFps === 30 ? { min: 30, max: 30 } : { min: Math.min(wantFps, 30), ideal: wantFps },
        },
      });
    } catch (err0) {
      logOnce("info", "CAMERA_FPS_FLOOR_REFUSED", { name: err0 && err0.name });
      got = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: rig.facingMode, ...camWant, frameRate: { ideal: wantFps } },
      });
    }
    if (mine !== rig.captureToken) {
      got.getTracks().forEach(tr => tr.stop());
      return;
    }
    rig.mediaStream = got;
    // Numbers only, so the frame rates the camera offers and the one it gives can be read from the phone afterwards.
    try {
      const tr = rig.mediaStream.getVideoTracks()[0];
      const cp = tr.getCapabilities ? tr.getCapabilities() : {};
      const st0 = tr.getSettings();
      localStorage.setItem(
        "bfa.camLog",
        JSON.stringify({
          at: Date.now(),
          fpsRange: cp.frameRate || null,
          set: { w: st0.width, h: st0.height, fps: st0.frameRate },
          exposureModes: cp.exposureMode || null,
          expTime: cp.exposureTime || null,
          expComp: cp.exposureCompensation || null,
        }),
      );
    } catch (err1) {
      logOnce("warn", "CAMERA_LOG_FAILED", { message: errText(err1) });
    }
    cap.videoEl.srcObject = rig.mediaStream;
    guardExposure(cap);
    cap.videoEl.addEventListener(
      "playing",
      () => {
        cap.videoEl.dataset.live = "1";
        cap.videoEl.closest(".cam-wrap")?.classList.add("live");
      },
      { once: true },
    ); // the camera picture shows only once it really plays (no placeholder)
    await cap.videoEl.play();
    if (mine !== rig.captureToken) return;
    readVideoQuality(cap);
    const vt = rig.mediaStream.getVideoTracks()[0];
    cap.camSource = checkCameraSource({
      label: vt && vt.label,
      facingMode: vt && vt.getSettings && vt.getSettings().facingMode,
    }); // a virtual camera shows itself by its name
  } catch (err) {
    if (mine !== rig.captureToken) {
      logEvent("info", "CAMERA_START_REPLACED", { name: err && err.name });
      return;
    }
    VW.capFail = err && (err.name === "NotFoundError" || err.name === "OverconstrainedError") ? "nocam" : "denied";
    if (cap.token === rig.captureToken && state.route === "capture") render();
    return;
  }
  if (cap.isSprint) {
    cap.hudFps.textContent = t("Motion timing ready", "मोशन टाइमिंग तैयार");
    // The 30 m run and the shuttle stop the clock when the torso crosses the line (C48): the pose model is loaded
    // in the background and read only near the finish. Without it the timing still works from the motion alone and
    // is rated amber with the reason.
    if (cap.torsoFinish)
      ensureMediaPipeLoaded(cap.test.key).then(
        () => {
          cap.finishPoseLoaded = true;
        },
        err => logEvent("warn", "POSE_FINISH_UNAVAILABLE", { message: String(err && err.message) }),
      );
    schedule(cap);
    return;
  }
  try {
    await ensureMediaPipeLoaded(cap.test.key);
    cap.hudFps.textContent = t("Pose AI ready", "पोज़ AI तैयार");
  } catch (err) {
    cap.hudLive.textContent =
      err instanceof ModelError
        ? err.message
        : t("The pose AI could not start on this phone.", "इस फ़ोन पर पोज़ AI शुरू नहीं हो सका।");
    if (!(err instanceof ModelError)) logEvent("error", "POSE_START_FAILED", { message: String(err && err.message) });
    return;
  }
  schedule(cap);
}

export function schedule(cap) {
  if (cap.token !== rig.captureToken) return;
  if (rig.loopT0 !== null) {
    const ms = performance.now() - rig.loopT0;
    rig.loopMsAvg = rig.loopMsAvg === null ? ms : 0.9 * rig.loopMsAvg + 0.1 * ms;
    rig.loopT0 = null;
  } // the app's whole time on a frame, in ms (the pose part is poseMsAvg)
  if (cap.useRVFC) cap.videoEl.requestVideoFrameCallback((nowArg, meta) => onFrame(cap, nowArg, meta));
  else rig.animFrameId = requestAnimationFrame(now => onFrame(cap, now, null));
}
