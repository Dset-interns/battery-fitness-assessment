// Reads the saved clip of a 30 m or shuttle run again (scored in src/tests/timed/timedClip.js). The clip is played once at normal speed; a slow phone misses
// frames then too, so those missing in the run are fetched one by one, the clip standing still for each. Near the finish the pose model gets each frame the same
// way, however long it takes. Numbers only: the clip is in a hidden element, and the small grey pictures are gone when the reading is over.
import { sprGray, sprMotion, sprShift } from "../measure/frameMotion.js";
import { cellsApart } from "../tests/timed/timedClip.js";
import { once, seen, READ_MAX_MS, FRAME_GAP_MS, SKIP_GAP_FACTOR } from "./clipReader.js";

/** The picture asked for is looked up this long after its start, so that rounding does not give the one before (ms). TUNABLES.md. */
export const SEEK_INTO_MS = 4;
/** The longest wait for one picture after a seek, and how long after the seek is done a new picture may still come (ms); without one the frame stays missing. TUNABLES.md. */
export const SEEK_MAX_MS = 3000;
export const SEEK_GRACE_MS = 150;

/** @typedef {import("../core/types.js").MotionFrame} MotionFrame */
/** @typedef {{g: Uint8Array, w: number, h: number, G?: any}} Gray */

/**
 * @param {Blob} blob the recording
 * @param {{source: (v: HTMLVideoElement) => any, ref: Gray|null, anchors: ReadonlyArray<Gray>}} o
 *   source: the picture turned upright, as the live pass takes it; ref: the grey picture the lines belong to; anchors: the live pictures for the clock check
 */
export async function openTimedClip(blob, { source, ref, anchors }) {
  const url = URL.createObjectURL(blob), v = document.createElement("video");
  const close = () => { v.removeAttribute("src"); v.load(); v.remove(); URL.revokeObjectURL(url); };
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
  v.style.cssText = "position:fixed;left:0;top:0;width:160px;height:90px;opacity:0.01;pointer-events:none;z-index:-1";      // in the picture but invisible, or its frames are not delivered (as in clipReader.js)
  document.body.appendChild(v);
  try {
    await once(v, "loadedmetadata", 15000);
    // A recording made by the phone's recorder often has no duration until it has been seeked to the end once
    if (!Number.isFinite(v.duration)) { v.currentTime = 1e7; await seen(v, "durationchange", 8000); await seen(v, "seeked", 4000); }
    if (!v.videoWidth || !Number.isFinite(v.duration) || !("requestVideoFrameCallback" in v)) throw new Error("the clip cannot be stepped on this phone");
  } catch (e) { close(); throw e; }
  const durationMs = v.duration * 1000;
  /** @type {Array<{t: number, pic: Gray}>} every frame read so far, in time order */ const seenFrames = [];
  const t0 = performance.now();
  let fetched = 0;
  /** @param {number} t */
  const keep = t => {
    let i = seenFrames.length; while (i > 0 && seenFrames[i - 1].t > t) i--;
    if (i > 0 && Math.abs(seenFrames[i - 1].t - t) < 1) return;
    seenFrames.splice(i, 0, { t, pic: sprGray(source(v)) });
  };
  /** Puts the clip at `ms` and gives the time of the picture that is then shown, or null when no new one came. @param {number} ms @returns {Promise<number|null>} */
  const showAt = ms => new Promise(res => {
    let id = 0, grace = /** @type {ReturnType<typeof setTimeout>|undefined} */ (undefined);
    const end = (/** @type {number|null} */ t) => { clearTimeout(limit); clearTimeout(grace); v.removeEventListener("seeked", sought); v.cancelVideoFrameCallback(id); res(t); };
    const sought = () => { grace = setTimeout(() => end(null), SEEK_GRACE_MS); };
    const limit = setTimeout(() => end(null), SEEK_MAX_MS);
    v.addEventListener("seeked", sought, { once: true });
    id = v.requestVideoFrameCallback((_n, md) => end(md.mediaTime * 1000));
    v.currentTime = ms / 1000;
  });

  /** The movement between the frames read so far. */
  const motion = () => {
    /** @type {MotionFrame[]} */ const frames = [];
    /** @type {number[][]} */ const apart = [];
    const first = seenFrames.length ? seenFrames[0].pic : null, base = ref && first && ref.w === first.w && ref.h === first.h ? ref : first;
    for (let i = 0; i < seenFrames.length; i++) {
      const { t, pic } = seenFrames[i];
      if (!pic.G) pic.G = pic === base || !base ? { x: 0, y: 0 } : sprShift(base, pic);
      const f = i ? sprMotion(seenFrames[i - 1].pic, pic, 22, base) : null;
      if (f) { frames.push({ postureOk: true, t, ...f }); apart.push(anchors.map(a => cellsApart(a, pic))); }
    }
    return { frames, apart, durationMs, fetched, readMs: Math.round(performance.now() - t0) };
  };

  /** Plays the clip once and gives the movement in the frames that were seen. @param {(share: number) => void} [onProgress] */
  async function play(onProgress) {
    if (v.currentTime > 0) { v.currentTime = 0; await seen(v, "seeked", 4000); }
    await new Promise((resolve, reject) => {
      const guard = setTimeout(() => end(() => reject(new Error("reading the clip took too long"))), READ_MAX_MS);
      const end = (/** @type {() => void} */ f) => { clearTimeout(guard); v.onended = v.onerror = null; v.pause(); f(); };
      v.onended = () => end(() => resolve(undefined));
      v.onerror = () => end(() => reject(new Error("the clip cannot be played")));
      /** @param {number} _now @param {{mediaTime: number}} md */
      const step = (_now, md) => {
        try { keep(md.mediaTime * 1000); if (onProgress) onProgress(Math.min(1, md.mediaTime * 1000 / durationMs)); }
        catch (e) { end(() => reject(e)); return; }
        if (!v.ended) v.requestVideoFrameCallback(step);
      };
      v.requestVideoFrameCallback(step);
      v.play().catch(e => end(() => reject(e)));
    });
    return motion();
  }

  /** Fetches the frames that were missed between two times. A gap that stays is a gap in the recording. @param {number} from @param {number} to @param {(share: number) => void} [onProgress] */
  async function fill(from, to, onProgress) {
    /** @type {number[]} */ const want = [];
    for (let i = 1; i < seenFrames.length; i++) {
      const a = seenFrames[i - 1].t, b = seenFrames[i].t;
      if (b < from || a > to || b - a <= FRAME_GAP_MS * SKIP_GAP_FACTOR) continue;
      for (let t = a + FRAME_GAP_MS; t < b - FRAME_GAP_MS / 2; t += FRAME_GAP_MS) want.push(t + FRAME_GAP_MS / 3);      // a third into the slot: the frames are not exactly evenly spaced
    }
    const stop = performance.now() + READ_MAX_MS;
    for (let i = 0; i < want.length; i++) {
      if (performance.now() > stop) throw new Error("reading the clip took too long");
      const t = await showAt(want[i]);
      if (t !== null) { keep(t); fetched++; }
      if (onProgress) onProgress((i + 1) / want.length);
    }
    return motion();
  }

  /**
   * The torso on the frames asked for. The clip stands still while the pose model works, so none is missed.
   * @param {number[]} times  frame times as play and fill gave them @param {(v: HTMLVideoElement, t: number, shift: number) => number|null} torsoX
   * @param {(share: number) => void} [onProgress]
   */
  async function readTorso(times, torsoX, onProgress) {
    /** @type {Map<number, number>} */ const out = new Map();
    for (let i = 0; i < times.length; i++) {
      const t = await showAt(times[i] + SEEK_INTO_MS), f = seenFrames.find(x => x.t === times[i]);
      if (f && t !== null && Math.abs(t - times[i]) < 1) { const x = torsoX(v, times[i], f.pic.G ? f.pic.G.x / f.pic.w : 0); if (x !== null) out.set(times[i], x); }
      if (onProgress) onProgress((i + 1) / times.length);
    }
    return out;
  }
  return { play, fill, readTorso, close };
}
