// The vertical jump, after the recording: every frame of the jump is decoded and read by the pose model
// (mp4Frames.js), then a few sharp standing pictures are read again with the body's outline for the size
// (src/tests/shared/standingSize.js). If this phone cannot decode frame by frame, the clip is played slowly instead
// (clipReader.js). The pictures stay on the phone.
import { MIN_TEXTURE, profileShift, stripProfile } from "../vision/bgShift.js";
import { sprGray } from "../vision/frameMotion.js";
import { maskTopInBand } from "../vision/heightVertex.js";
import { FRAME_GAP_MS, REACH_STRIDE, SHIFT_EVERY, SKIP_GAP_FACTOR, TAIL_MS, readClip } from "./clipReader.js";
import { openFrames } from "./mp4Frames.js";

/** @typedef {{headY: number, soleY: number|null, jointY: number}} Stand */
/** @typedef {NonNullable<Awaited<ReturnType<typeof openFrames>>>} Frames */

/**
 * Another picture of the recording by jumping the player there.
 * @param {Blob} blob
 * @param {number[]} times
 * @param {(c: HTMLCanvasElement, t: number) => void|Promise<void>} work
 */
async function seekPictures(blob, times, work) {
  const v = document.createElement("video");
  const url = URL.createObjectURL(blob);
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  const wait = (/** @type {string} */ ev) =>
    new Promise((ok, no) => {
      const to = setTimeout(() => no(new Error("timeout " + ev)), 5000);
      v.addEventListener(
        ev,
        () => {
          clearTimeout(to);
          ok(undefined);
        },
        { once: true },
      );
    });
  try {
    await wait("loadeddata");
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    for (const t of times) {
      const there = wait("seeked");
      v.currentTime = (t + 5) / 1000;
      await there;
      /** @type {CanvasRenderingContext2D} */ (c.getContext("2d")).drawImage(v, 0, 0);
      await work(c, t);
    }
  } finally {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
  }
}

/**
 * The pictures at these times (ms, times of read frames).
 * @param {Blob} blob
 * @param {Frames|null} film
 * @param {number[]} times
 * @param {(c: HTMLCanvasElement, t: number) => void|Promise<void>} work
 */
export async function picturesAt(blob, film, times, work) {
  if (!times.length) return;
  const list = [...times].sort((a, b) => a - b);
  if (film) await film.each(list[0], list[list.length - 1], t => list.some(x => Math.abs(x - t) < 1), work);
  else await seekPictures(blob, list, work);
}

/**
 * @param {Blob} blob
 * @param {{pose: any, window: {fromMs: number, strideUntilMs: number, toMs: number}|null, onProgress?: (share:
 *   number) => void, onFallback?: (message: string) => void}} o
 * @returns {Promise<{clip: any, film: Frames|null}>} clip: as readClip gives it
 */
export async function readJumpClip(blob, { pose, window: win, onProgress, onFallback }) {
  const t0 = performance.now();
  let lastTs = -1;
  const counted = {
    detectForVideo: (/** @type {any} */ v, /** @type {number} */ ts) => {
      lastTs = Math.max(lastTs + 1, ts);
      return pose.detectForVideo(v, lastTs);
    },
  }; // the model wants rising times, also when the reading starts again
  try {
    const film = await openFrames(blob);
    if (!film) throw new Error("not readable frame by frame");
    const end = film.times.reduce((m, t) => Math.max(m, t), 0);
    const from = win ? win.fromMs : Math.max(0, end - TAIL_MS);
    const to = Math.min(end, win ? win.toMs : end);
    const stride = win ? win.strideUntilMs : 0;
    const frames = /** @type {any[]} */ ([]);
    let n = 0;
    let k = 0;
    let ref = /** @type {any} */ (null);
    let camY = 0;
    let camOk = false;
    let tried = 0;
    let ok = 0;
    let proc = 0;
    await film.each(
      from,
      to,
      t => t >= stride || n++ % REACH_STRIDE === 0,
      async (c, t) => {
        const p0 = performance.now();
        const res = counted.detectForVideo(c, Math.round(t));
        const lm = res.landmarks && res.landmarks[0] ? res.landmarks[0] : null;
        if (k++ % SHIFT_EVERY === 0) {
          const g = sprGray(/** @type {any} */ (c));
          const prof = stripProfile(g, lm);
          if (prof && !ref && prof.texture >= MIN_TEXTURE) ref = prof;
          const d = ref && prof ? profileShift(ref, prof) : null;
          camOk = d !== null;
          if (d !== null) camY = (d * c.height) / g.h;
          if (ref && prof) {
            tried++;
            if (d !== null) ok++;
          }
        }
        frames.push({ t, lm, camY, camOk });
        proc += performance.now() - p0;
        if (onProgress) onProgress(Math.min(1, (t - from) / Math.max(1, to - from)));
        if (k % 4 === 0) await new Promise(r => setTimeout(r, 0)); // the bar moves
      },
    );
    const inside = film.times.filter(t => t >= from && t <= to).sort((a, b) => a - b);
    // holes the camera or the recorder left; the reading leaves none
    const skipped = inside.filter((t, i) => i > 0 && t - inside[i - 1] > FRAME_GAP_MS * SKIP_GAP_FACTOR).length;
    return {
      film,
      clip: {
        frames,
        W: film.W,
        H: film.H,
        readMs: Math.round(performance.now() - t0),
        rate: null,
        by: "frames",
        skipped,
        durationMs: Math.round(end),
        window: win,
        seekMs: null,
        tailMs: win ? null : TAIL_MS,
        procMs: Math.round(proc / Math.max(1, frames.length)),
        alignShare: tried ? Math.round((100 * ok) / tried) / 100 : 0,
      },
    };
  } catch (e) {
    if (onFallback) onFallback(String(e instanceof Error ? e.message : e));
    return {
      film: null,
      clip: { ...(await readClip(blob, { pose: counted, window: win, onProgress })), by: "player" },
    };
  }
}

/**
 * Top of the head and floor under the feet of the standing athlete, px.
 * @param {HTMLCanvasElement} c
 * @param {any} pose pictures, with outline
 * @param {(m: any) => any} readMask
 * @returns {Stand|null}
 */
export function readStand(c, pose, readMask) {
  const r = pose.detect(c);
  const lm = (r.landmarks || [])[0];
  const raw = (r.segmentationMasks || [])[0];
  const W = c.width;
  const H = c.height;
  try {
    const m = lm && raw ? readMask(raw) : null;
    if (!m) return null;
    const Y = (/** @type {number} */ i) => lm[i].y * H;
    const jointY = Math.max(Y(29), Y(30), Y(31), Y(32));
    const tall = jointY - Y(0);
    if (!(tall > 0)) return null;
    const headY = maskTopInBand(m, W, H, ((lm[7].x + lm[8].x) / 2) * W, 0.05 * tall, Y(0) - 0.25 * tall, Y(0));
    if (headY === null) return null;
    // Down from the feet to the end of the outline, over the width of the feet only
    const xs = [27, 28, 29, 30, 31, 32].map(i => lm[i].x * W);
    const c0 = Math.max(0, Math.floor(((Math.min(...xs) - 0.02 * tall) * m.w) / W));
    const c1 = Math.min(m.w - 1, Math.ceil(((Math.max(...xs) + 0.02 * tall) * m.w) / W));
    let soleY = /** @type {number|null} */ (null);
    for (
      let y = Math.min(m.h - 1, Math.round(((jointY + 0.08 * tall) * m.h) / H)),
        top = Math.floor(((jointY - 0.05 * tall) * m.h) / H);
      y >= top && soleY === null;
      y--
    ) {
      let hits = 0;
      for (let x = c0; x <= c1; x++) if (m.data[y * m.w + x] > m.thr) hits++;
      if (hits >= 4) soleY = ((y + 1) * H) / m.h;
    }
    return { headY, soleY, jointY };
  } finally {
    (r.segmentationMasks || []).forEach((/** @type {any} */ q) => q.close && q.close());
  }
}
