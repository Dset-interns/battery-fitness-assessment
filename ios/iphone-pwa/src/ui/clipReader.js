// Reads a saved recording frame by frame with the pose model, after the recording has stopped, and reports the body points of every frame with the camera's own shake.
// The live pass can only keep up with about 16 of the camera's 30 frames a second on a test phone; this pass plays the clip slowly enough to read nearly every one.
// Numbers only: the clip is played in a hidden element that is never shown, and nothing is drawn or kept from it except the body points.
import { sprGray, sprShift } from "../measure/frameMotion.js";

/** The clip is first read at this speed (1 = real time). The pose model needs about 45 ms a frame and a 30 fps clip gives one every 33 ms, so real time drops frames. */
export const READ_START_RATE = 0.6;
/** It is slowed down to at least this speed when frames are skipped, and sped up to at most this when it keeps up. */
export const READ_MIN_RATE = 0.12;
export const READ_MAX_RATE = 1;
/** The part of the clip before the window is played at this speed, with no analysis. */
export const SKIP_RATE = 4;
/** After this many frames in a row with none skipped, the reading speeds up by a tenth. */
export const SPEED_UP_AFTER = 20;
/** The camera's shift is measured every this many frames and held between (it costs about 12 ms a frame). */
export const SHIFT_EVERY = 2;
/** Give up on the whole read after this long (ms), keeping what was read. */
export const READ_MAX_MS = 180000;

/** @param {HTMLMediaElement} el @param {string} ev @param {number} ms */
const once = (el, ev, ms) => new Promise((res, rej) => {
  const to = setTimeout(() => { el.removeEventListener(ev, ok); rej(new Error("timeout " + ev)); }, ms);
  const ok = () => { clearTimeout(to); res(undefined); };
  el.addEventListener(ev, ok, { once: true });
});

/** Like once, but a timeout is an answer (false), not an error: some phones fire no event for a seek that changes nothing. @param {HTMLMediaElement} el @param {string} ev @param {number} ms */
const seen = (el, ev, ms) => once(el, ev, ms).then(() => true, () => false);

/**
 * @param {Blob} blob the recording
 * @param {{pose: {detectForVideo: (v: HTMLVideoElement, ts: number) => {landmarks?: Array<Array<{x: number, y: number, visibility?: number}>>}}, onProgress?: (share: number) => void, window?: {fromMs: number, toMs: number}|null}} o
 * @returns {Promise<{frames: Array<{t: number, lm: Array<{x: number, y: number, visibility?: number}>|null, camY: number, camOk: boolean}>, W: number, H: number, readMs: number, rate: number, skipped: number, durationMs: number, window: {fromMs: number, toMs: number}|null}>}
 */
export async function readClip(blob, { pose, onProgress, window: win = null }) {
  const url = URL.createObjectURL(blob);
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
  v.style.cssText = "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0";
  document.body.appendChild(v);
  const t0 = performance.now();
  try {
    await once(v, "loadedmetadata", 15000);
    // A recording made by the phone's recorder often has no duration until it has been seeked to the end once
    if (!Number.isFinite(v.duration)) { v.currentTime = 1e7; await seen(v, "durationchange", 8000); await seen(v, "seeked", 4000); v.currentTime = 0; await seen(v, "seeked", 4000); }
    const W = v.videoWidth, H = v.videoHeight, durationMs = Number.isFinite(v.duration) ? v.duration * 1000 : 0;
    if (!W || !H || !("requestVideoFrameCallback" in v)) throw new Error("the clip cannot be stepped on this phone");
    /** @type {Array<{t: number, lm: Array<{x: number, y: number, visibility?: number}>|null, camY: number, camOk: boolean}>} */ const frames = [];
    /** @type {ReturnType<typeof sprGray>|null} */ let ref = null;
    let lastCamOk = true, lastTs = -1, lastPresented = -1, clean = 0, skipped = 0, rate = READ_START_RATE, n = 0, lastCamY = 0;
    const from = win ? win.fromMs : 0, to = win ? win.toMs : Infinity;
    v.playbackRate = win && from > 0 ? SKIP_RATE : rate;
    await new Promise((resolve, reject) => {
      const guard = setTimeout(() => resolve(undefined), READ_MAX_MS);
      const done = () => { clearTimeout(guard); resolve(undefined); };
      v.addEventListener("ended", done, { once: true });
      v.addEventListener("error", () => { clearTimeout(guard); reject(new Error("the clip cannot be played")); }, { once: true });
      /** @param {number} _now @param {{mediaTime: number, presentedFrames?: number}} md */
      const step = (_now, md) => {
        try {
          const mt = md.mediaTime * 1000;
          if (mt > to) { done(); return; }
          if (mt >= from) {
            if (v.playbackRate === SKIP_RATE) v.playbackRate = rate;
            // The browser counts the frames it shows: more than one since the last read means frames went by unread
            const shown = md.presentedFrames;
            if (typeof shown === "number" && lastPresented >= 0) {
              if (shown - lastPresented > 1) { skipped += shown - lastPresented - 1; clean = 0; rate = Math.max(READ_MIN_RATE, rate * 0.8); v.playbackRate = rate; }
              else if (++clean >= SPEED_UP_AFTER) { clean = 0; rate = Math.min(READ_MAX_RATE, rate * 1.1); v.playbackRate = rate; }
            }
            if (typeof shown === "number") lastPresented = shown;
            const ts = Math.max(lastTs + 1, Math.round(mt)); lastTs = ts;
            const res = pose.detectForVideo(v, ts);
            if (n % SHIFT_EVERY === 0) {
              const g = sprGray(v);
              if (!ref) ref = g;
              const sh = ref === g ? { y: 0, oky: true } : sprShift(ref, g);
              lastCamOk = sh.oky; lastCamY = sh.oky ? sh.y * H / g.h : 0;
            }
            n++;
            frames.push({ t: mt, lm: res.landmarks && res.landmarks[0] ? res.landmarks[0] : null, camY: lastCamY, camOk: lastCamOk });
            if (onProgress) onProgress(Math.min(1, (mt - from) / Math.max(1, Math.min(to, durationMs || to) - from)));
          }
        } catch (e) { clearTimeout(guard); reject(e); return; }
        if (!v.ended) v.requestVideoFrameCallback(step);
      };
      v.requestVideoFrameCallback(step);
      v.play().catch(reject);
    });
    v.pause();
    return { frames, W, H, readMs: Math.round(performance.now() - t0), rate: Math.round(rate * 100) / 100, skipped, durationMs: Math.round(durationMs), window: win };
  } finally {
    v.removeAttribute("src"); v.load(); v.remove(); URL.revokeObjectURL(url);
  }
}
