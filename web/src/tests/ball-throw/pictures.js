// The picture kept with a ball throw: the moment of the landing with line 1 at the heels, line 2 where the ball
// touched the ground, its path through the air, and the place where it left the hands.
import { LINE_COLOURS, PICTURE_QUALITY } from "../shared/linePictures.js";
import { pictureOf } from "./place.js";

/** @typedef {{x: number, d: number, z: number}} Place */
/** @typedef {{cam: import("./place.js").Cam, heel: Place, land: Place, release: Place|null, arc: Place[]}} Drawing */
const L = (/** @type {string} */ lang, /** @type {string} */ en, /** @type {string} */ hi) => (lang === "hi" ? hi : en);

/** How far a line reaches towards the phone and away from it (cm). Own design. */
const NEAR_CM = 60;
const FAR_CM = 90;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} W
 * @param {number} H
 * @param {Drawing} q
 * @param {number} cm
 * @param {string} lang
 */
export function drawThrow(ctx, W, H, q, cm, lang) {
  const k = H / 720;
  const size = Math.round(24 * k);
  const dark = "rgba(0,0,0,.6)";
  const at = (/** @type {Place} */ p) => pictureOf(p, q.cam);
  ctx.save();
  ctx.font = `700 ${size}px -apple-system, sans-serif`;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const stroke = (/** @type {Array<{x: number, y: number}>} */ v, /** @type {string} */ col) => {
    for (const [c, w] of /** @type {const} */ ([
      [dark, 6],
      [col, 3],
    ])) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w * k;
      ctx.beginPath();
      v.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
  };
  const text = (
    /** @type {string} */ s,
    /** @type {number} */ x,
    /** @type {number} */ y,
    /** @type {string} */ col,
  ) => {
    const half = ctx.measureText(s).width / 2 + 8 * k;
    const X = Math.min(W - half, Math.max(half, x));
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.lineWidth = 5 * k;
    ctx.strokeStyle = dark;
    ctx.strokeText(s, X, y);
    ctx.fillStyle = col;
    ctx.fillText(s, X, y);
  };
  stroke(q.arc.map(at), "#fff");
  const line = (/** @type {Place} */ p, /** @type {string} */ col, /** @type {string} */ word) => {
    const a = at({ ...p, z: p.z - NEAR_CM });
    const b = at({ ...p, z: p.z + FAR_CM });
    stroke([a, b], col);
    text(word, a.x, Math.min(H - size * 1.2, a.y + 6 * k), col);
    return a;
  };
  const a = line(q.heel, LINE_COLOURS.reach, L(lang, "1 Heels", "1 एड़ियाँ"));
  const b = line(q.land, LINE_COLOURS.jump, L(lang, "2 Landing", "2 गिरना"));
  stroke([a, b], LINE_COLOURS.jump);
  if (q.release) {
    const r = at(q.release);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 8 * k, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(r.x, r.y, 5 * k, 0, 7);
    ctx.fill();
    text(L(lang, "Let go", "छोड़ा"), r.x, Math.max(0, r.y - 1.6 * size), "#fff");
  }
  const s = `${(cm / 100).toFixed(2)} m`;
  const w = ctx.measureText(s).width + size;
  const h = size * 1.6;
  const x = (a.x + b.x) / 2 - w / 2;
  const y = (a.y + b.y) / 2 - h / 2;
  ctx.fillStyle = "rgba(0,0,0,.75)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(s, x + w / 2, y + h / 2);
  ctx.restore();
}

/** @param {ImageData} pic @param {Drawing} q @param {number} cm @param {string} lang @returns {Promise<Blob|null>} */
export function throwPictureOf(pic, q, cm, lang) {
  const c = document.createElement("canvas");
  c.width = pic.width;
  c.height = pic.height;
  const x = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
  x.putImageData(pic, 0, 0);
  drawThrow(x, c.width, c.height, q, cm, lang);
  return new Promise(ok => c.toBlob(ok, "image/jpeg", PICTURE_QUALITY));
}

/**
 * What is said under the picture.
 * @param {{cm: number, releaseCm: number|null, heightCm: number, distCm: number, gravityPct: number}} s
 * @param {string} lang
 * @returns {string[]}
 */
export function throwSumLines(s, lang) {
  const m = (/** @type {number} */ cm) => (cm / 100).toFixed(2);
  return [
    L(
      lang,
      `From the heels to the first touch: ${m(s.cm)} m. This is the score`,
      `एड़ियों से ज़मीन को पहली बार छूने तक: ${m(s.cm)} मीटर। यही स्कोर है`,
    ),
    s.releaseCm === null
      ? L(lang, "The point of release was not seen", "छोड़ने की जगह नहीं दिखी")
      : L(lang, `From the point of release: ${m(s.releaseCm)} m`, `गेंद छोड़ने की जगह से: ${m(s.releaseCm)} मीटर`),
    L(
      lang,
      `Size from the height, ${s.heightCm} cm, ${m(s.distCm)} m from the phone. The fall of the ball differs by ${s.gravityPct.toFixed(1)} %`,
      `आकार ऊँचाई से, ${s.heightCm} सेमी, फ़ोन से ${m(s.distCm)} मीटर। गेंद का गिरना ${s.gravityPct.toFixed(1)} % अलग बताता है`,
    ),
  ];
}
