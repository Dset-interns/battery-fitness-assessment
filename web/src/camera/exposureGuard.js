// Keeps a camera at 30 frames a second in a dim room (the rule is src/camera/camExposure.js). It counts the frames
// the camera delivers; when they are too few, the exposure is set by hand and the gain is raised step by step
// until the picture is as bright as before. If that does not make the camera faster, or the room is too dark, the
// camera is put back to automatic and left alone. With light enough again it goes back to automatic and keeps
// watching.
import { BRIGHT_DRIFT, BRIGHT_TOL, HAND_EXPOSURE, ISO_START, SLOW_FPS, SLOW_LOOKS, gainStep } from "./camExposure.js";

/**
 * How often the camera is looked at, and how long a new setting is given to take (ms); the most steps to find
 * the gain.
 */
export const GUARD_EVERY_MS = 1500;
export const SETTLE_MS = 500;
export const GAIN_STEPS_MAX = 6;

/** The picture is made this small to read how bright it is (px). */
const SMALL_W = 36;
const SMALL_H = 64;

/**
 * What is read from the picture: the frames the camera has delivered so far, and the mean brightness (0 to
 * 255), or null when not known.
 * @param {any} track @param {HTMLVideoElement} video
 */
export function cameraReader(track, video) {
  let cx = /** @type {CanvasRenderingContext2D|null} */ (null);
  return {
    frames: () =>
      track.stats && Number.isFinite(track.stats.deliveredFrames)
        ? track.stats.deliveredFrames
        : video.getVideoPlaybackQuality
          ? video.getVideoPlaybackQuality().totalVideoFrames
          : null,
    bright: () => {
      if (!video.videoWidth || video.readyState < 2) return null;
      if (!cx) {
        const c = document.createElement("canvas");
        c.width = SMALL_W;
        c.height = SMALL_H;
        cx = c.getContext("2d", { willReadFrequently: true });
      }
      if (!cx) return null;
      cx.drawImage(video, 0, 0, SMALL_W, SMALL_H);
      const d = cx.getImageData(0, 0, SMALL_W, SMALL_H).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
      return sum / (3 * SMALL_W * SMALL_H);
    },
  };
}

/**
 * @param {MediaStream|null} stream
 * @param {HTMLVideoElement} video the element that shows the stream
 * @param {(level: "info"|"warn", code: string, data: Record<string, unknown>) => void} log
 * @param {{read?: {frames: () => number|null, bright: () => number|null}, now?: () => number, hidden?: () =>
 *   boolean}} [o]
 * @returns {() => void} stops the guard; an exposure set by hand is put back to automatic
 */
export function startExposureGuard(stream, video, log, o = {}) {
  const tr = /** @type {any} */ (stream && stream.getVideoTracks ? stream.getVideoTracks()[0] : null);
  const cp = tr && tr.getCapabilities ? tr.getCapabilities() : {};
  if (!tr || !tr.applyConstraints || !cp.exposureTime || !cp.iso || !(cp.exposureMode || []).includes("manual"))
    return () => {};
  const read = o.read || cameraReader(tr, video);
  const now = o.now || (() => performance.now());
  const hidden = o.hidden || (() => document.hidden);
  const wait = (/** @type {number} */ ms) => new Promise(res => setTimeout(res, ms));
  let busy = false;
  let over = false;
  let byHand = false;
  let slow = 0;
  let iso = 0;
  let want = 0;
  let last = /** @type {{n: number, t: number}|null} */ (null);
  const hand = async (/** @type {number} */ g) => {
    iso = g;
    byHand = true;
    await tr.applyConstraints({ advanced: [{ exposureMode: "manual", exposureTime: HAND_EXPOSURE, iso: g }] });
  };
  const auto = async () => {
    byHand = false;
    await tr.applyConstraints({ advanced: [{ exposureMode: "continuous" }] });
  };
  /**
   * Frames a second since the last look; null at the first look, or after a pause (the page was hidden, so the
   * timer slept).
   */
  const rate = () => {
    const n = read.frames();
    const t = now();
    const was = last;
    last = n === null ? null : { n, t };
    return was && n !== null && t - was.t < 2 * GUARD_EVERY_MS ? ((n - was.n) * 1000) / (t - was.t) : null;
  };
  /**
   * Steps the gain until the picture is as bright as wanted.
   * @param {number} tol
   * @returns {Promise<"keep"|"auto"|"dark">}
   */
  const findGain = async tol => {
    for (let i = 0; i < GAIN_STEPS_MAX && !over; i++) {
      const b = read.bright();
      if (b === null) return "keep";
      const g = gainStep({ iso, bright: b, want, isoMin: cp.iso.min, isoMax: cp.iso.max, tol: i ? BRIGHT_TOL : tol });
      if (g.do !== "set") return g.do;
      await hand(g.iso);
      await wait(SETTLE_MS);
    }
    return "keep";
  };
  const look = async () => {
    const fps = rate();
    if (fps === null) return;
    slow = fps < SLOW_FPS ? slow + 1 : 0;
    if (!byHand) {
      const b = read.bright();
      if (slow < SLOW_LOOKS || !b) return;
      want = b;
      await hand(Math.max(cp.iso.min, Math.min(cp.iso.max, ISO_START)));
      await wait(SETTLE_MS);
      const end = await findGain(BRIGHT_TOL);
      slow = 0;
      last = null;
      if (over) return;
      if (end === "dark") {
        stop();
        log("warn", "CAMERA_EXPOSURE_TOO_DARK", { fps: Math.round(fps * 10) / 10, iso });
        return;
      }
      log("info", "CAMERA_EXPOSURE_CAPPED", { fps: Math.round(fps * 10) / 10, iso, bright: Math.round(want) });
      return;
    }
    if (slow >= SLOW_LOOKS) {
      stop();
      log("warn", "CAMERA_EXPOSURE_NOT_TAKEN", { fps: Math.round(fps * 10) / 10, iso });
      return;
    } // set by hand and still slow: the light is not the reason
    const end = await findGain(BRIGHT_DRIFT);
    if (end === "auto" && !over) {
      await auto();
      slow = 0;
      last = null;
      log("info", "CAMERA_EXPOSURE_AUTO", { iso });
    }
  };
  const timer = setInterval(() => {
    if (tr.readyState !== "live") {
      byHand = false;
      stop();
      return;
    }
    if (busy) return;
    if (hidden()) {
      last = null;
      return;
    }
    busy = true;
    look()
      .catch(e => {
        stop();
        log("warn", "CAMERA_EXPOSURE_FAILED", { message: String(e && e.message) });
      })
      .finally(() => {
        busy = false;
      });
  }, GUARD_EVERY_MS);
  const stop = () => {
    if (over) return;
    over = true;
    clearInterval(timer);
    if (byHand && tr.readyState === "live")
      auto().catch(e => log("info", "CAMERA_EXPOSURE_AUTO_FAILED", { message: String(e && e.message) }));
  };
  return stop;
}
