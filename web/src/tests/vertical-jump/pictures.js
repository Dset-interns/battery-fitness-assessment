// The two lines of the vertical jump, standing reach and jump reach: on the live picture while recording, and on
// the picture of the highest point kept with the result.
import { LINE_COLOURS, PICTURE_QUALITY } from "../shared/linePictures.js";

/**
 * @typedef {{y1: number|null, y2: number|null, cm: number|null, about: boolean}} Lines rows in px; about: the
 *   number is only the live estimate
 */

const L = (/** @type {string} */ lang, /** @type {string} */ en, /** @type {string} */ hi) => (lang === "hi" ? hi : en);

/** @param {CanvasRenderingContext2D} ctx @param {number} W @param {number} H @param {Lines} q @param {string} lang */
export function drawJumpLines(ctx, W, H, q, lang) {
  const k = H / 1280;
  const size = Math.round(26 * k);
  const dark = "rgba(0,0,0,.6)";
  ctx.save();
  ctx.font = `700 ${size}px -apple-system, sans-serif`;
  ctx.textBaseline = "bottom";
  ctx.lineCap = "round";
  const line = (/** @type {number} */ y, /** @type {string} */ col, /** @type {string} */ word) => {
    for (const [c, w] of /** @type {const} */ ([
      [dark, 6],
      [col, 3],
    ])) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w * k;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.lineWidth = 5 * k;
    ctx.strokeStyle = dark;
    ctx.textAlign = "left";
    ctx.strokeText(word, 14 * k, y - 8 * k);
    ctx.fillStyle = col;
    ctx.fillText(word, 14 * k, y - 8 * k);
  };
  if (q.y1 !== null) line(q.y1, LINE_COLOURS.reach, L(lang, "1 Reach", "1 पहुँच"));
  if (q.y2 !== null) line(q.y2, LINE_COLOURS.jump, L(lang, "2 Jump", "2 कूद"));
  if (q.y1 !== null && q.y2 !== null) {
    const x = W * 0.86;
    const up = 12 * k;
    ctx.strokeStyle = LINE_COLOURS.jump;
    ctx.lineWidth = 3 * k;
    ctx.beginPath();
    ctx.moveTo(x, q.y1);
    ctx.lineTo(x, q.y2);
    ctx.moveTo(x - up, q.y2 + up);
    ctx.lineTo(x, q.y2);
    ctx.lineTo(x + up, q.y2 + up);
    ctx.stroke();
    if (q.cm !== null) {
      const text = `${q.about ? L(lang, "about ", "लगभग ") + Math.round(q.cm) : q.cm.toFixed(1)} cm`;
      const w = ctx.measureText(text).width + size;
      const h = size * 1.6;
      const bx = Math.min(W - w - 8 * k, x - w / 2);
      const by = (q.y1 + q.y2) / 2 - h / 2;
      ctx.fillStyle = "rgba(0,0,0,.75)";
      ctx.beginPath();
      ctx.roundRect(bx, by, w, h, h / 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, bx + w / 2, by + h / 2);
    }
  }
  ctx.restore();
}

/**
 * The picture of the highest point with both lines.
 * @param {HTMLCanvasElement} c the frame, drawn on
 * @param {Lines} q
 * @param {string} lang
 * @returns {Promise<Blob|null>}
 */
export function linesPicture(c, q, lang) {
  drawJumpLines(/** @type {CanvasRenderingContext2D} */ (c.getContext("2d")), c.width, c.height, q, lang);
  return new Promise(ok => c.toBlob(ok, "image/jpeg", PICTURE_QUALITY));
}

/**
 * What is said under the picture.
 * @param {{jump: true, cm: number, heightCm: number, distCm: number|null, airCm?: number|null}} s
 * @param {string} lang
 * @returns {string[]}
 */
export function jumpSumLines(s, lang) {
  return [
    L(lang, `Line 2 minus line 1: ${s.cm.toFixed(1)} cm`, `रेखा 2 घटा रेखा 1: ${s.cm.toFixed(1)} सेमी`),
    s.distCm === null
      ? L(lang, `Size from the height, ${s.heightCm} cm`, `आकार ऊँचाई से, ${s.heightCm} सेमी`)
      : L(
          lang,
          `Size from the height, ${s.heightCm} cm, ${(s.distCm / 100).toFixed(1)} m from the phone`,
          `आकार ऊँचाई से, ${s.heightCm} सेमी, फ़ोन से ${(s.distCm / 100).toFixed(1)} मीटर`,
        ),
    ...(typeof s.airCm !== "number"
      ? []
      : [
          L(
            lang,
            `Check by the time in the air: ${s.airCm.toFixed(1)} cm`,
            `हवा में रहने के समय से जाँच: ${s.airCm.toFixed(1)} सेमी`,
          ),
        ]),
  ];
}
