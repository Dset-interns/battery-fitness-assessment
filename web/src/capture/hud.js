// @ts-nocheck
// The live text over the picture: time, tilt, frame rate, the live number.
import { placeLayers } from "../camera/camWorld.js";
import { t } from "../shared/i18n.js";
import { noDash } from "../ui/parts/html.js";
import { noEmoji } from "../ui/parts/kit.js";

export function prepareHud(cap) {
  // The status line over the camera: one line in a panel of one fixed size. It changes calmly: a flip between fine
  // and foul is shown only after it has held HUD_FLIP_MS, and the words or numbers are renewed at most every
  // HUD_TEXT_MS, so the panel does not flicker from frame to frame (provisional, docs/development/TUNABLES.md).
  cap.HUD_FLIP_MS = 300;
  cap.HUD_TEXT_MS = 400;
  cap.hudShown = null;
  cap.hudPendSince = 0;

  // Before recording, once a second: has the picture shifted against the scene saved when the reference was set?
  // Then the reference is void.
  cap.moveCheckAt = 0;
  // Which way up the camera frame is, from the tilt sensor (src/camera/camTurn.js), kept while recording. If the
  // system itself turned the screen (an iPhone without rotation lock), the frames already come upright. The
  // drawing layers are laid over the picture again when it changes or the box changes size.
  cap.camWrapEl = /** @type {HTMLElement|null} */ (cap.videoEl.closest(".cam-wrap"));
  if (cap.camWrapEl) {
    placeLayers(cap.camWrapEl);
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => placeLayers(cap.camWrapEl));
      ro.observe(cap.camWrapEl);
    }
  }

  // The torso midpoint of the athlete on the current video frame, in the reference frame's 0..1 coordinates (the
  // same as the motion centre and the lines), or null when the pose model found no usable torso. The athlete is
  // the person nearest the motion.
  cap.poseFrameWarned = false;
}

function hudShow(cap, foul, text) {
  const now = performance.now();
  if (cap.hudShown && foul !== cap.hudShown.foul) {
    if (!cap.hudPendSince) cap.hudPendSince = now;
    if (now - cap.hudPendSince < cap.HUD_FLIP_MS) return;
  } else if (cap.hudShown && now - cap.hudShown.at < cap.HUD_TEXT_MS) {
    cap.hudPendSince = 0;
    return;
  }
  cap.hudPendSince = 0;
  cap.hudShown = { foul, at: now };
  cap.hudMetric.className = `hud-live-metric ${foul ? "bad" : ""}`;
  cap.hudMetricVal.textContent = text;
  const jrs = document.getElementById("jrStatus");
  if (jrs) jrs.textContent = text;
  if (cap.test.key !== "vertical_jump" && !cap.isBroad && !cap.isBall && cap.isRecording) {
    const sub = document.getElementById("jgSub");
    const ovr = document.getElementById("jgOverlay");
    if (sub) sub.textContent = text;
    if (ovr) ovr.className = `jg t-${foul ? "fix" : "wait"}`;
  } // the guided tests write their own lines (jgTick, bgTick, tgTick)
}

export function showEval(cap, ev) {
  const isFoul = !ev.postureOk || ev.kneeOk === false;
  cap.hudFps.textContent = `${Math.round(cap.fps)} fps · ${!isFoul ? t("POSE VALID", "पोज़ मान्य") : t("FOUL / GATE BLOCKED", "फाउल / गेट अवरुद्ध")}`;
  hudShow(cap, isFoul, noEmoji(noDash(ev.liveMetric) || "") || t("Waiting for pose", "पोज़ की प्रतीक्षा"));
  const camWrapEl = document.querySelector(".cam-wrap");
  if (camWrapEl) {
    camWrapEl.classList.toggle("ok", !isFoul);
    camWrapEl.classList.toggle("out", isFoul);
    const zl = document.getElementById("capZoneLbl");
    if (zl) zl.textContent = isFoul ? t("Out of zone", "ज़ोन से बाहर") : t("In position", "सही स्थिति");
  }
  cap.hudLive.textContent = noDash(ev.reason);
}
