// The upright camera frame for everything that measures, and the layer that draws over the picture in the same
// upright frame (src/camera/camTurn.js says why). With the phone upright (turn 0) nothing is copied: the video
// itself is the source and the layer is not turned, so the portrait tests cost exactly what they did. With the
// phone on its side, each new video frame is drawn once, turned, into one canvas that every reader shares. Browser
// only. Numbers only: the canvas is never shown or saved.
import { screenToWorldVec, worldSize, worldToScreenVec } from "./camTurn.js";

let q = 0;

/** @type {(HTMLCanvasElement & {_c?: CanvasRenderingContext2D}) | null} */
let cv = null;

let lastT = -1;
let lastV = /** @type {HTMLVideoElement|null} */ (null);
let lastQ = -1;

/** Set the quarter turn (0..3) that makes the camera frame upright. */
export function setTurn(/** @type {number} */ n) {
  q = ((n % 4) + 4) % 4;
}

/** The quarter turn in use. */
export const turn = () => q;

/** The size of the upright frame. @param {HTMLVideoElement} video */
export const frameSize = video => worldSize(video.videoWidth || 0, video.videoHeight || 0, q);

/**
 * The upright frame: the video itself at turn 0, or the shared canvas with the current video frame turned into it.
 * @param {HTMLVideoElement} video
 * @returns {HTMLVideoElement|HTMLCanvasElement}
 */
export function frameSource(video) {
  if (!q || !video.videoWidth) return video;
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const { w, h } = worldSize(vw, vh, q);
  if (!cv || cv.width !== w || cv.height !== h) {
    cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    cv._c = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d", { willReadFrequently: false }));
    lastT = -1;
  }
  if (video.currentTime !== lastT || video !== lastV || q !== lastQ) {
    const c = /** @type {CanvasRenderingContext2D} */ (cv._c);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.translate(w / 2, h / 2);
    c.rotate((q * Math.PI) / 2);
    c.drawImage(video, -vw / 2, -vh / 2, vw, vh);
    c.setTransform(1, 0, 0, 1, 0, 0);
    lastT = video.currentTime;
    lastV = video;
    lastQ = q;
  }
  return cv;
}

/**
 * The box of the drawing layer, in the upright frame's own directions: the picture box with its sides swapped
 * when the turn is a quarter.
 * @param {HTMLElement} wrap the picture box
 */
export function layerBox(wrap) {
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  return q % 2 ? { w: h, h: w } : { w, h };
}

/**
 * Lays the drawing layer over the picture: same centre, sides swapped and turned back by the turn. The layers
 * read these two numbers and the angle (class "camworld" in the page's CSS).
 * @param {HTMLElement} wrap
 */
export function placeLayers(wrap) {
  const b = layerBox(wrap);
  wrap.style.setProperty("--cww", b.w + "px");
  wrap.style.setProperty("--cwh", b.h + "px");
  wrap.style.setProperty("--cwr", -90 * q + "deg");
}

/**
 * A point on the screen as a point in the drawing layer (pixels from its top left corner, in the upright directions).
 * @param {number} clientX @param {number} clientY @param {HTMLElement} wrap
 */
export function layerPoint(clientX, clientY, wrap) {
  const r = wrap.getBoundingClientRect();
  const b = layerBox(wrap);
  const v = screenToWorldVec(clientX - (r.left + r.width / 2), clientY - (r.top + r.height / 2), q);
  return { x: v.x + b.w / 2, y: v.y + b.h / 2 };
}

/**
 * A point of the drawing layer as a point in the picture box (pixels from the box's top left corner), for
 * things laid over the picture that are not turned (the magnifier).
 * @param {{x: number, y: number}} p @param {HTMLElement} wrap
 */
export function wrapPoint(p, wrap) {
  const b = layerBox(wrap);
  const v = worldToScreenVec(p.x - b.w / 2, p.y - b.h / 2, q);
  return { x: v.x + wrap.clientWidth / 2, y: v.y + wrap.clientHeight / 2 };
}
