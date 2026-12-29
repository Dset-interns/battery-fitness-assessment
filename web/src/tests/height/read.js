// Height: reads the saved recording again after it has stopped, for src/tests/height/reread.js to judge. The
// live reading works on a small picture between two camera frames; here there is time, so the A4 sheet is measured
// in the full picture, the floor line over many pictures, and the straight edges of the room are looked at for a
// phone turned to one side. Numbers only: the recording is opened in a hidden element, and nothing is drawn on the
// screen or kept from it.
import { findA4, findA4In } from "../../vision/sheet/a4Find.js";
import { lineSegments } from "../../vision/sheet/a4Edges.js";
import { sheetPlane } from "../../vision/sheet/a4Plane.js";
import { evalHeightFrame } from "./measure.js";
import { FOOT_NEAR_CM, FOOT_PAD, findWallFoot } from "./wallFoot.js";
import { wallTurn } from "./wallTurn.js";

/** Pictures read, spread evenly over the part in which the athlete was measured. Own design. */
export const REREAD_LOOKS = 24;

/**
 * The sheet is looked for in a box around where the live reading had it, this many sheet lengths to each side;
 * its length may differ from the live one by this share, and its middle by this share of the picture's width.
 */
export const SHEET_BOX = 1.5;
export const SHEET_NEAR = 0.08;
export const SHEET_PLACE = 0.05;

/**
 * Give up on one step of the recording, and on the whole second reading, after this long (ms). The result is
 * then amber, not lost.
 */
export const SEEK_MAX_MS = 4000;
export const REREAD_MAX_MS = 60000;

/** @param {HTMLVideoElement} v @param {string} ev @param {number} ms @param {() => void} go */
const wait = (v, ev, ms, go) =>
  new Promise((/** @type {(ok: boolean) => void} */ res) => {
    const end = (/** @type {boolean} */ ok) => {
      clearTimeout(to);
      v.removeEventListener(ev, yes);
      res(ok);
    };
    const yes = () => end(true);
    const to = setTimeout(() => end(false), ms);
    v.addEventListener(ev, yes);
    go();
  });

/**
 * @param {Blob} blob the recording
 * @param {{pose: {detectForVideo: (c: HTMLCanvasElement, ts: number) => any}, readMask: (m: any) => any, turn:
 *   number, from: number, to: number, live: {refPx: number, refCm: number, mid: {x: number, y: number}},
 *   horizonY: number, onProgress?: (share: number) => void}} o turn: quarter turns that make the picture upright
 *   (src/camera/camTurn.js); from, to: the part to read, as shares of the recording
 * @returns {Promise<import("./reread.js").Reread>}
 */
export async function readHeightClip(blob, { pose, readMask, turn, from, to, live, horizonY, onProgress }) {
  const t0 = performance.now();
  const url = URL.createObjectURL(blob);
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.style.cssText = "position:fixed;left:0;top:0;width:90px;height:160px;opacity:0.01;pointer-events:none;z-index:-1";
  document.body.appendChild(v);
  try {
    if (
      !(await wait(v, "loadeddata", 15000, () => {
        v.src = url;
      }))
    )
      throw new Error("the recording did not open");
    if (!Number.isFinite(v.duration))
      await wait(v, "seeked", 8000, () => {
        v.currentTime = 1e7;
      }); // a recording made by the phone may not know its length until it was at its end once
    const dur = v.duration;
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    const W = turn % 2 ? vh : vw;
    const H = turn % 2 ? vw : vh;
    if (!Number.isFinite(dur) || !(dur > 0) || !W || !H) throw new Error("the recording has no length or no picture");
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const cx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d", { willReadFrequently: true }));
    const cmPerPx = live.refCm / live.refPx;
    const box = SHEET_BOX * live.refPx;
    /** @type {import("./reread.js").Reread["looks"]} */ const looks = [];
    const sheetIn = (/** @type {Uint8Array} */ plane) => {
      const mine = (/** @type {import("../../vision/sheet/a4Find.js").Candidate[]} */ cs) =>
        cs
          .filter(
            c =>
              Math.abs(c.longPx / live.refPx - 1) <= SHEET_NEAR &&
              Math.hypot((c.ends[0].x + c.ends[1].x) / 2 - live.mid.x, (c.ends[0].y + c.ends[1].y) / 2 - live.mid.y) <=
                SHEET_PLACE * W,
          )
          .sort((a, b) => b.score - a.score)[0];
      const c =
        mine(
          findA4In(plane, W, H, {
            x0: live.mid.x - box,
            y0: live.mid.y - box,
            x1: live.mid.x + box,
            y1: live.mid.y + box,
          }),
        ) || mine(findA4(plane, W, H)); // not found in the box: the whole picture, whose contrast is judged differently
      return c ? { px: c.longPx, ends: c.ends, corners: c.corners } : null;
    };
    /** @type {Array<{g: Uint8Array, heelY: number, x: number, x0: number, x1: number}>} */ const pics = [];
    /** @type {any} */ let prev = null;
    for (let i = 0; i < REREAD_LOOKS && performance.now() - t0 < REREAD_MAX_MS; i++) {
      const s = from + ((to - from) * (i + 0.5)) / REREAD_LOOKS;
      if (
        !(await wait(v, "seeked", SEEK_MAX_MS, () => {
          v.currentTime = s * dur;
        }))
      )
        continue;
      cx.setTransform(1, 0, 0, 1, W / 2, H / 2);
      cx.rotate((turn * Math.PI) / 2);
      cx.drawImage(v, -vw / 2, -vh / 2);
      cx.setTransform(1, 0, 0, 1, 0, 0);
      const rgba = cx.getImageData(0, 0, W, H).data;
      const res = pose.detectForVideo(cv, Math.round((i * 1000) / 15) + 1);
      const masks = res.segmentationMasks || [];
      try {
        // a second person in the picture: this one is not used
        const lm = res.landmarks && res.landmarks.length === 1 ? res.landmarks[0] : null;
        /** @type {typeof looks[number]} */ const look = { stands: false, topY: null, heelX: null, sheet: null };
        look.sheet = sheetIn(sheetPlane(rgba, W * H));
        if (lm) {
          const out = evalHeightFrame({
            lm,
            mask: readMask(masks[0]),
            W,
            H,
            scale: { cmPerPx },
            prev,
            floorY: null,
            lang: "en",
            horizonY,
          });
          prev = out.prev;
          if (out.ev.postureOk) {
            const xs = [27, 28, 29, 30, 31, 32].map(k => lm[k].x * W);
            const g = new Uint8Array(W * H);
            for (let k = 0; k < g.length; k++)
              g[k] = (rgba[4 * k] * 77 + rgba[4 * k + 1] * 150 + rgba[4 * k + 2] * 29) >> 8;
            Object.assign(look, { stands: true, topY: out.ev.vertexY, heelX: ((lm[29].x + lm[30].x) / 2) * W });
            pics.push({
              g,
              heelY: out.ev.soleLmY,
              x: /** @type {number} */ (look.heelX),
              x0: Math.min(...xs),
              x1: Math.max(...xs),
            });
          }
        }
        looks.push(look);
      } finally {
        for (const m of masks) m.close();
      }
      if (onProgress) onProgress((i + 1) / REREAD_LOOKS);
      await new Promise(r => setTimeout(r, 0)); // the page can draw the progress
    }
    const mean = (/** @type {typeof pics} */ P) => {
      const m = new Float32Array(W * H);
      for (const p of P) for (let k = 0; k < m.length; k++) m[k] += p.g[k] / P.length;
      return m;
    };
    const med = (/** @type {number[]} */ a) => [...a].sort((p, q) => p - q)[a.length >> 1];
    const xRef = pics.length ? med(pics.map(p => p.x)) : 0;
    const heelY = pics.length ? med(pics.map(p => p.heelY)) : 0;
    const foot = (/** @type {typeof pics} */ P) => {
      if (!P.length) return null;
      const nearPx = FOOT_NEAR_CM / cmPerPx;
      const half = Math.ceil(2 * nearPx + (0.035 * H) / 2 + FOOT_PAD);
      const y0 = Math.max(0, Math.round(heelY) - half);
      const rows = Math.min(H, Math.round(heelY) + half) - y0;
      return findWallFoot(mean(P).subarray(y0 * W, (y0 + rows) * W), W, rows, y0, {
        heelY,
        xRef,
        skip: [Math.min(...P.map(p => p.x0)) - 0.08 * W, Math.max(...P.map(p => p.x1)) + 0.08 * W],
        nearPx,
        slope0: 0,
      });
    };
    const h = pics.length >> 1;
    return {
      looks,
      ground: foot(pics),
      halves: [foot(pics.slice(0, h)), foot(pics.slice(h))],
      turn: pics.length ? wallTurn(lineSegments(mean(pics), W, H), W, H) : null,
      W,
      H,
      readMs: Math.round(performance.now() - t0),
    };
  } finally {
    v.removeAttribute("src");
    v.load();
    v.remove();
    URL.revokeObjectURL(url);
  }
}
