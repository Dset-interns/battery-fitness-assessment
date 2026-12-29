// Reads a saved recording frame by frame with the pose model, after the recording has stopped, and reports the
// body points of every frame with the camera's own shake. The live pass can only keep up with about 16 of the
// camera's 30 frames a second on a test phone; this pass plays the clip slowly enough to read nearly every one.
// Numbers only: the clip is played in a hidden element that is never shown, and nothing is drawn or kept from it
// except the body points.
import { MIN_TEXTURE, profileShift, stripProfile } from "../vision/bgShift.js";
import { sprGray } from "../vision/frameMotion.js";

/**
 * The clip is first read at this speed (1 = real time). The pose model needs about 45 ms a frame and a 30 fps
 * clip gives one every 33 ms, so real time drops frames.
 */
export const READ_START_RATE = 0.6;

/** It is slowed down to at least this speed when frames are skipped, and sped up to at most this when it keeps up. */
export const READ_MIN_RATE = 0.12;

export const READ_MAX_RATE = 1;

/** The part of the clip before the window is played at this speed, with no analysis. */
export const SKIP_RATE = 4;

/**
 * In the part before the jump step (the standing reach), only every this-many-th frame is read: the fingertip
 * height there needs a few frames, not all of them.
 */
export const REACH_STRIDE = 3;

/** The camera's shift is measured every this many frames and held between (it costs about 12 ms a frame). */
export const SHIFT_EVERY = 2;

/**
 * A gap between two read frames of more than this many times the usual gap is counted as skipped frames (for
 * the record only; the speed follows the measured time per frame).
 */
export const SKIP_GAP_FACTOR = 1.7;

/** With no window known, only the last this-many ms of the clip are read (the jump is at its end). */
export const TAIL_MS = 12000;

/**
 * The speed is set so that the pose model finishes a frame inside the gap between two frames of the clip, with
 * this margin (1.25 = a quarter longer than measured).
 */
export const RATE_MARGIN = 1.25;

/** The usual gap between two frames of a 30 fps clip (ms). */
export const FRAME_GAP_MS = 33.3;

/** Give up on the whole read after this long (ms), keeping what was read. */
export const READ_MAX_MS = 180000;

/** @param {HTMLMediaElement} el @param {string} ev @param {number} ms */
const once = (el, ev, ms) =>
  new Promise((res, rej) => {
    const to = setTimeout(() => {
      el.removeEventListener(ev, ok);
      rej(new Error("timeout " + ev));
    }, ms);
    const ok = () => {
      clearTimeout(to);
      res(undefined);
    };
    el.addEventListener(ev, ok, { once: true });
  });

/**
 * Like once, but a timeout is an answer (false), not an error: some phones fire no event for a seek that
 * changes nothing.
 * @param {HTMLMediaElement} el
 * @param {string} ev
 * @param {number} ms
 */
const seen = (el, ev, ms) =>
  once(el, ev, ms).then(
    () => true,
    () => false,
  );

/**
 * @param {Blob} blob the recording
 * @param {{pose: {detectForVideo: (v: HTMLVideoElement, ts: number) => {landmarks?: Array<Array<{x: number, y:
 *   number, visibility?: number}>>}}, onProgress?: (share: number) => void, window?: {fromMs: number,
 *   strideUntilMs?: number, toMs: number}|null, tsBase?: number}} o
 * @returns {Promise<{frames: Array<{t: number, lm: Array<{x: number, y: number, visibility?: number}>|null,
 *   camY: number, camOk: boolean}>, W: number, H: number, readMs: number, rate: number, skipped: number,
 *   durationMs: number, window: {fromMs: number, strideUntilMs?: number, toMs: number}|null, seekMs: number|null,
 *   tailMs: number|null, procMs: number, alignShare: number}>}
 */
export async function readClip(blob, { pose, onProgress, window: win = null, tsBase = 0 }) {
  const url = URL.createObjectURL(blob);
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  // in the picture but invisible: a video outside it is not shown, so its frames are not delivered on time
  v.style.cssText = "position:fixed;left:0;top:0;width:90px;height:160px;opacity:0.01;pointer-events:none;z-index:-1";
  document.body.appendChild(v);
  const t0 = performance.now();
  try {
    await once(v, "loadedmetadata", 15000);
    // A recording made by the phone's recorder often has no duration until it has been seeked to the end once
    if (!Number.isFinite(v.duration)) {
      v.currentTime = 1e7;
      await seen(v, "durationchange", 8000);
      await seen(v, "seeked", 4000);
      v.currentTime = 0;
      await seen(v, "seeked", 4000);
    }
    const W = v.videoWidth;
    const H = v.videoHeight;
    const durationMs = Number.isFinite(v.duration) ? v.duration * 1000 : 0;
    if (!W || !H || !("requestVideoFrameCallback" in v)) throw new Error("the clip cannot be stepped on this phone");
    /**
     * @type {Array<{t: number, lm: Array<{x: number, y: number, visibility?: number}>|null, camY: number,
     *   camOk: boolean}>}
     */ const frames = [];
    /** @type {ReturnType<typeof stripProfile>|null} */ let ref = null;
    let lastCamOk = false;
    let lastTs = -1;
    let lastMt = -1;
    let skipped = 0;
    let alignTried = 0;
    let alignOk = 0;
    let rate = READ_START_RATE;
    let n = 0;
    let kShift = 0;
    let lastCamY = 0;
    const tail = !win && durationMs > TAIL_MS ? durationMs - TAIL_MS : 0;
    const from = win ? win.fromMs : tail;
    const to = win ? win.toMs : Infinity;
    let proc = 45; // ms the pose model and the picture step take per frame, averaged
    const strideUntil = win && win.strideUntilMs !== undefined ? win.strideUntilMs : 0;
    let seekMs = null;
    if (from > 0) {
      // Straight to the start of the part that matters; if the phone cannot jump there, play up to it fast with no
      // analysis
      const s0 = performance.now();
      v.currentTime = from / 1000;
      const ok = await seen(v, "seeked", 4000);
      seekMs = ok ? Math.round(performance.now() - s0) : null;
    }
    v.playbackRate = from > 0 && seekMs === null ? SKIP_RATE : rate;
    await new Promise((resolve, reject) => {
      const guard = setTimeout(() => resolve(undefined), READ_MAX_MS);
      const done = () => {
        clearTimeout(guard);
        resolve(undefined);
      };
      v.addEventListener("ended", done, { once: true });
      v.addEventListener(
        "error",
        () => {
          clearTimeout(guard);
          reject(new Error("the clip cannot be played"));
        },
        { once: true },
      );
      /** @param {number} _now @param {{mediaTime: number, presentedFrames?: number}} md */
      const step = (_now, md) => {
        try {
          const mt = md.mediaTime * 1000;
          if (mt > to) {
            done();
            return;
          }
          if (mt >= from) {
            if (v.playbackRate === SKIP_RATE) v.playbackRate = rate;
            if (lastMt >= 0 && mt - lastMt > FRAME_GAP_MS * SKIP_GAP_FACTOR) skipped++;
            lastMt = mt;
            const p0 = performance.now();
            const stride = mt < strideUntil && n++ % REACH_STRIDE !== 0;
            if (stride) {
              proc = 0.85 * proc + 0.15 * (performance.now() - p0);
              if (!v.ended) v.requestVideoFrameCallback(step);
              return;
            }
            const ts = Math.max(lastTs + 1, Math.round(mt) + tsBase);
            lastTs = ts;
            const res = pose.detectForVideo(v, ts);
            if (kShift++ % SHIFT_EVERY === 0) {
              const g = sprGray(v);
              const prof = stripProfile(g, res.landmarks && res.landmarks[0] ? res.landmarks[0] : null);
              if (prof && !ref && prof.texture >= MIN_TEXTURE) ref = prof;
              const d = ref && prof ? profileShift(ref, prof) : null;
              lastCamOk = d !== null;
              if (d !== null) lastCamY = (d * H) / g.h;
              if (ref && prof) {
                alignTried++;
                if (d !== null) alignOk++;
              }
            }
            proc = 0.85 * proc + 0.15 * (performance.now() - p0);
            const want = Math.min(READ_MAX_RATE, Math.max(READ_MIN_RATE, FRAME_GAP_MS / (proc * RATE_MARGIN)));
            if (Math.abs(want - rate) / rate > 0.1) {
              rate = want;
              v.playbackRate = rate;
            }
            frames.push({
              t: mt,
              lm: res.landmarks && res.landmarks[0] ? res.landmarks[0] : null,
              camY: lastCamY,
              camOk: lastCamOk,
            });
            if (onProgress) onProgress(Math.min(1, (mt - from) / Math.max(1, Math.min(to, durationMs || to) - from)));
          }
        } catch (e) {
          clearTimeout(guard);
          reject(e);
          return;
        }
        if (!v.ended) v.requestVideoFrameCallback(step);
      };
      v.requestVideoFrameCallback(step);
      v.play().catch(reject);
    });
    v.pause();
    return {
      frames,
      W,
      H,
      readMs: Math.round(performance.now() - t0),
      rate: Math.round(rate * 100) / 100,
      skipped,
      durationMs: Math.round(durationMs),
      window: win,
      seekMs,
      tailMs: tail || null,
      procMs: Math.round(proc),
      alignShare: alignTried ? Math.round((100 * alignOk) / alignTried) / 100 : 0,
    };
  } finally {
    v.removeAttribute("src");
    v.load();
    v.remove();
    URL.revokeObjectURL(url);
  }
}
