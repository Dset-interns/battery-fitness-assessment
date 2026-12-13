// Reads a saved recording frame by frame with the pose model, after the recording has stopped, and reports the body points of every frame with the camera's own shake.
// The live pass can only keep up with about 16 of the camera's 30 frames a second on a test phone; this pass plays the clip slowly enough to read nearly every one.
// Numbers only: the clip is played in a hidden element that is never shown, and nothing is drawn or kept from it except the body points.
import { sprGray, sprShift } from "../measure/frameMotion.js";

/** The clip is first played at this speed (1 = real time). The pose model needs about 45 ms a frame and a 30 fps clip gives one every 33 ms, so real time drops frames. */
export const READ_START_RATE = 0.5;
/** It is slowed down to at least this speed when frames are being skipped. */
export const READ_MIN_RATE = 0.12;
/** A gap between two read frames of more than this many times the usual gap means frames were skipped. */
export const SKIP_GAP_FACTOR = 1.7;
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
 * @param {{pose: {detectForVideo: (v: HTMLVideoElement, ts: number) => {landmarks?: Array<Array<{x: number, y: number, visibility?: number}>>}}, onProgress?: (share: number) => void}} o
 * @returns {Promise<{frames: Array<{t: number, lm: Array<{x: number, y: number, visibility?: number}>|null, camY: number}>, W: number, H: number, readMs: number, rate: number, skipped: number, durationMs: number}>}
 */
export async function readClip(blob, { pose, onProgress }) {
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
    /** @type {Array<{t: number, lm: Array<{x: number, y: number, visibility?: number}>|null, camY: number}>} */ const frames = [];
    /** @type {ReturnType<typeof sprGray>|null} */ let ref = null;
    let lastTs = -1, lastMt = -1, gap0 = 0, skipped = 0, rate = READ_START_RATE;
    const gaps = /** @type {number[]} */ ([]);
    v.playbackRate = rate;
    await new Promise((resolve, reject) => {
      const guard = setTimeout(() => resolve(undefined), READ_MAX_MS);
      const done = () => { clearTimeout(guard); resolve(undefined); };
      v.addEventListener("ended", done, { once: true });
      v.addEventListener("error", () => { clearTimeout(guard); reject(new Error("the clip cannot be played")); }, { once: true });
      /** @param {number} _now @param {{mediaTime: number}} md */
      const step = (_now, md) => {
        try {
          const mt = md.mediaTime * 1000;
          if (lastMt >= 0) {
            const g = mt - lastMt;
            if (gaps.length < 12) { gaps.push(g); gap0 = gaps.slice().sort((a, b) => a - b)[gaps.length >> 1]; }
            else if (g > gap0 * SKIP_GAP_FACTOR) { skipped++; rate = Math.max(READ_MIN_RATE, rate * 0.75); v.playbackRate = rate; }
          }
          lastMt = mt;
          const ts = Math.max(lastTs + 1, Math.round(mt)); lastTs = ts;
          const res = pose.detectForVideo(v, ts);
          const g = sprGray(v);
          if (!ref) ref = g;
          const sh = ref === g ? { y: 0, oky: true } : sprShift(ref, g);
          frames.push({ t: mt, lm: res.landmarks && res.landmarks[0] ? res.landmarks[0] : null, camY: sh.oky ? sh.y * H / g.h : 0 });
          if (onProgress && durationMs) onProgress(Math.min(1, mt / durationMs));
        } catch (e) { clearTimeout(guard); reject(e); return; }
        if (!v.ended) v.requestVideoFrameCallback(step);
      };
      v.requestVideoFrameCallback(step);
      v.play().catch(reject);
    });
    v.pause();
    return { frames, W, H, readMs: Math.round(performance.now() - t0), rate: Math.round(rate * 100) / 100, skipped, durationMs: Math.round(durationMs) };
  } finally {
    v.removeAttribute("src"); v.load(); v.remove(); URL.revokeObjectURL(url);
  }
}
