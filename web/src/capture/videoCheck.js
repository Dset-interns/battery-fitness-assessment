// @ts-nocheck
// Is the camera's picture good enough to record (size, frames a second)?
import { rig } from "../camera/rig.js";
import { BLOCK_BELOW_FPS, checkVideo, videoAction } from "../protocol/videoQuality.js";
import { t } from "../shared/i18n.js";
import { errText, logEvent } from "../shared/log.js";
import { syncDecl } from "./declarations.js";

// The video the camera delivers (size from the track, frame rate measured from the decoded frames): 720p at 30 fps
// is required. Under the rules in src/protocol/videoQuality.js: below 1280×720 or below 27 fps the recording is
// blocked; 27 to 29 fps is allowed and capped at amber.
function videoText(cap, c) {
  return `${c.width ?? "?"}×${c.height ?? "?"} · ${c.fps === null ? "? fps" : Math.round(c.fps) + " fps"}`;
}

function showVideoQuality(cap) {
  const el = document.getElementById("vidQuality");
  if (!el) return;
  const act = videoAction(cap.vq);
  el.style.color = act === "allow" ? "var(--green)" : act === "warn" ? "var(--amber)" : "var(--red)";
  el.textContent =
    !cap.vq.known && cap.vq.ok
      ? `${t("Video", "वीडियो")}: ${videoText(cap, cap.vq)}`
      : act === "allow"
        ? `✅ ${t("Video", "वीडियो")}: ${videoText(cap, cap.vq)}`
        : act === "warn"
          ? `⚠ ${t(`Video ${videoText(cap, cap.vq)}, a little below 30 fps. A brighter place helps. You can record; the result is rated amber.`, `वीडियो ${videoText(cap, cap.vq)}, 30 fps से थोड़ा कम। अधिक रोशनी से मदद मिलती है। रिकॉर्ड कर सकते हैं; नतीजा एम्बर रहेगा।`)}`
          : `⚠ ${
              cap.vq.meetsResolution === false
                ? t(
                    `The camera picture is ${videoText(cap, cap.vq)}, smaller than 1280×720. Use the back camera.`,
                    `कैमरे की तस्वीर ${videoText(cap, cap.vq)} है, 1280×720 से छोटी। पीछे वाला कैमरा उपयोग करें।`,
                  )
                : t(
                    `The camera is giving ${videoText(cap, cap.vq)}; ${BLOCK_BELOW_FPS} fps or more is needed. Move to a brighter place and wait a few seconds.`,
                    `कैमरा ${videoText(cap, cap.vq)} दे रहा है; ${BLOCK_BELOW_FPS} fps या अधिक चाहिए। अधिक रोशनी वाली जगह जाएँ और कुछ सेकंड रुकें।`,
                  )
            }`;
  syncDecl(cap);
}

// Frame rate from the decoder: the frames the video element has shown over a few seconds, not the rate asked for.
export function readVideoQuality(cap) {
  const track = rig.mediaStream && rig.mediaStream.getVideoTracks()[0];
  const st = track && track.getSettings ? track.getSettings() : {};
  cap.vq = checkVideo({
    width: st.width || cap.videoEl.videoWidth,
    height: st.height || cap.videoEl.videoHeight,
    fps: st.frameRate,
  });
  showVideoQuality(cap);
  if (!cap.videoEl.getVideoPlaybackQuality) return;
  // Measured over 2.5 s, and again as long as it is not good enough: a phone busy just as the camera opened kept
  // Done off until the camera was opened again (24 Dec 2026)
  const measureFps = () => {
    const q0 = cap.videoEl.getVideoPlaybackQuality();
    const t0 = performance.now();
    setTimeout(() => {
      if (cap.token !== rig.captureToken || cap.isRecording) return;
      const q1 = cap.videoEl.getVideoPlaybackQuality();
      const dt = (performance.now() - t0) / 1000;
      const n = q1.totalVideoFrames - q0.totalVideoFrames;
      const was = videoAction(cap.vq);
      if (dt > 1 && n > 0) {
        cap.vq = checkVideo({ width: cap.vq.width, height: cap.vq.height, fps: n / dt });
        showVideoQuality(cap);
        if (videoAction(cap.vq) !== was) syncDecl(cap);
        logEvent("info", "CAMERA_VIDEO", {
          w: cap.vq.width,
          h: cap.vq.height,
          fps: Math.round((cap.vq.fps ?? 0) * 10) / 10,
          action: videoAction(cap.vq),
        });
      }
      // Sit and reach asks for 1080p; a phone that cannot keep 30 fps with it goes back to 720p, once
      if (
        cap.test.key === "sit_and_reach" &&
        videoAction(cap.vq) !== "allow" &&
        Math.min(cap.vq.width ?? 0, cap.vq.height ?? 0) > 720 &&
        track &&
        track.applyConstraints
      ) {
        const small = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
        track.applyConstraints(small).then(
          () => {
            if (cap.token === rig.captureToken && !cap.isRecording) readVideoQuality(cap);
          },
          e => logEvent("warn", "CAMERA_SIZE_KEPT", { message: errText(e) }),
        );
        return;
      }
      if (videoAction(cap.vq) !== "allow") measureFps();
    }, 2500);
  };
  measureFps();
}
