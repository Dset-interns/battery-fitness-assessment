// The two lines of the broad jump on the floor: line 1 at the front of the toes, line 2 at the back of the heels,
// drawn as they would lie there, with the distance between them. On the live picture (about, from the pose points)
// and on the picture kept with the result (exact, from bjumpRead.js).
import { onFloor } from "../../vision/ray.js";
import { floorFromSide, floorToPicture } from "../shared/sidePicture.js";
import { toB } from "../shared/matchPictures.js";
import { LINE_COLOURS, PICTURE_QUALITY } from "../shared/linePictures.js";
/** @typedef {import("../sit-reach/handAndHeels.js").Floor} Floor */

/** @typedef {{x: number, y: number}} Pt */
/**
 * @typedef {{floor: Floor, along: Pt, line1: Pt|null, line2: Pt|null, cm: number|null, about: boolean, move?:
 *   import("../shared/sidePicture.js").Match|null}} BroadLines line1, line2, along: on the floor (cm); move: from
 *   the floor's picture to the one drawn on
 */

const L = (/** @type {string} */ lang, /** @type {string} */ en, /** @type {string} */ hi) => (lang === "hi" ? hi : en);

/** How far a line reaches past the foot, towards the phone and away from it (cm). Own design. */
export const LINE_NEAR_CM = 45;
export const LINE_FAR_CM = 75;

/**
 * The nose is this share of the height under the top of the head; the toe point this share behind the end of
 * the shoe. For the live lines only; own design.
 */
const NOSE_DOWN = 0.07;
const TOE_ON = 0.012;

/** The ends of a line across the jump, px. @param {Pt} p @param {BroadLines} q @returns {[Pt, Pt]} */
export function lineEnds(p, q) {
  const far = q.along.x >= 0 ? 1 : -1;
  const at = (/** @type {number} */ k) => {
    const s = floorToPicture({ x: p.x - far * q.along.y * k, y: p.y + far * q.along.x * k }, q.floor);
    return q.move ? toB(s, q.move) : s;
  };
  return [at(-LINE_NEAR_CM), at(LINE_FAR_CM)];
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} W
 * @param {number} H
 * @param {BroadLines} q
 * @param {string} lang
 */
export function drawBroadLines(ctx, W, H, q, lang) {
  const k = H / 720;
  const size = Math.round(24 * k);
  const dark = "rgba(0,0,0,.6)";
  ctx.save();
  ctx.font = `700 ${size}px -apple-system, sans-serif`;
  ctx.lineCap = "round";
  const line = (/** @type {Pt} */ p, /** @type {string} */ col, /** @type {string} */ word) => {
    const [a, b] = lineEnds(p, q);
    for (const [c, w] of /** @type {const} */ ([
      [dark, 6],
      [col, 3],
    ])) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w * k;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const y = Math.min(H - size * 1.2, a.y + 6 * k);
    const x = Math.min(W - size * 3, Math.max(size * 3, a.x));
    ctx.lineWidth = 5 * k;
    ctx.strokeStyle = dark;
    ctx.strokeText(word, x, y);
    ctx.fillStyle = col;
    ctx.fillText(word, x, y);
    return a;
  };
  const a = q.line1 ? line(q.line1, LINE_COLOURS.reach, L(lang, "1 Start", "1 शुरू")) : null;
  const b = q.line2 ? line(q.line2, LINE_COLOURS.jump, L(lang, "2 Landing", "2 उतरना")) : null;
  if (a && b) {
    // from line to line, nearer to the phone than the feet
    const d = Math.sign(b.x - a.x) || 1;
    const up = 10 * k;
    const x = b.x - d * 3 * k;
    ctx.strokeStyle = LINE_COLOURS.jump;
    ctx.lineWidth = 3 * k;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(x, b.y);
    ctx.moveTo(x - d * up, b.y - up);
    ctx.lineTo(x, b.y);
    ctx.lineTo(x - d * up, b.y + up);
    ctx.stroke();
    if (q.cm !== null) {
      const text = `${q.about ? L(lang, "about ", "लगभग ") + Math.round(q.cm) : q.cm.toFixed(1)} cm`;
      const w = ctx.measureText(text).width + size;
      const h = size * 1.6;
      const bx = (a.x + b.x) / 2 - w / 2;
      const by = (a.y + b.y) / 2 - h / 2;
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
 * The picture of the landing with both lines.
 * @param {ImageData} pic
 * @param {BroadLines} q
 * @param {string} lang
 * @returns {Promise<Blob|null>}
 */
export function broadPictureOf(pic, q, lang) {
  const c = document.createElement("canvas");
  c.width = pic.width;
  c.height = pic.height;
  const x = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
  x.putImageData(pic, 0, 0);
  drawBroadLines(x, c.width, c.height, q, lang);
  return new Promise(ok => c.toBlob(ok, "image/jpeg", PICTURE_QUALITY));
}

/**
 * The lines while recording, from the pose points: line 1 when the stand is done, line 2 when the athlete has
 * landed. They only show what the app sees; the result is read from the recording.
 * @param {{heightCm: number}} o
 */
export function newBroadLive({ heightCm }) {
  let q = /** @type {BroadLines|null} */ (null);
  let dir = 1;
  const pts =
    (/** @type {any[]} */ lm, /** @type {number} */ W, /** @type {number} */ H) => (/** @type {number} */ i) => ({
      x: lm[i].x * W,
      y: lm[i].y * H,
    });
  /** the foot nearer to the phone: the lower one in the picture @param {(i: number) => Pt} P */
  const near = P =>
    Math.max(P(29).y, P(31).y) >= Math.max(P(30).y, P(32).y)
      ? { heel: P(29), toe: P(31) }
      : { heel: P(30), toe: P(32) };
  return {
    lines: () => q,
    /**
     * @param {any[]|null} lm
     * @param {number} W
     * @param {number} H
     * @param {{pitchUp: number, roll: number, fPx: number}} cam
     */
    start(lm, W, H, cam) {
      q = null;
      if (!lm || lm.length < 33) return;
      const P = pts(lm, W, H);
      const n = near(P);
      const low = Math.max(n.heel.y, n.toe.y);
      const nose = P(0);
      const tall = (low - nose.y) / (1 - NOSE_DOWN);
      if (!(tall > 0)) return;
      dir = Math.sign(n.toe.x - n.heel.x) || 1;
      const floor = floorFromSide({
        heightCm,
        head: { x: nose.x, y: low - tall },
        sole: { x: (n.heel.x + n.toe.x) / 2, y: low },
        pitchUpDeg: cam.pitchUp,
        rollDeg: cam.roll,
        fPx: cam.fPx,
        w: W,
        h: H,
      });
      const at = floor && onFloor({ x: n.toe.x + dir * TOE_ON * tall, y: low }, floor);
      if (!floor || !at) return;
      q = { floor, along: { x: dir, y: 0 }, line1: { x: at.x, y: at.z }, line2: null, cm: null, about: true };
    },
    /** @param {any[]|null} lm @param {number} W @param {number} H */
    land(lm, W, H) {
      if (!q || !q.line1 || !lm || lm.length < 33) return;
      const n = near(pts(lm, W, H));
      const at = onFloor({ x: n.heel.x, y: Math.max(n.heel.y, n.toe.y) }, q.floor);
      if (!at) return;
      q = { ...q, line2: { x: at.x, y: at.z }, cm: Math.max(0, dir * (at.x - q.line1.x)) };
    },
  };
}

/**
 * What is said under the picture.
 * @param {{broad: true, cm: number, heightCm: number, distCm: number, footFromCm: number|null, footToCm:
 *   number|null}} s
 * @param {string} lang
 * @returns {string[]}
 */
export function broadSumLines(s, lang) {
  return [
    L(
      lang,
      `Front of the toes to back of the rear heel: ${s.cm.toFixed(1)} cm`,
      `पंजों के आगे से पिछली एड़ी के पीछे तक: ${s.cm.toFixed(1)} सेमी`,
    ),
    L(
      lang,
      `Size from the height, ${s.heightCm} cm, ${(s.distCm / 100).toFixed(1)} m from the phone`,
      `आकार ऊँचाई से, ${s.heightCm} सेमी, फ़ोन से ${(s.distCm / 100).toFixed(1)} मीटर`,
    ),
    ...(s.footFromCm === null || s.footToCm === null
      ? []
      : [
          L(
            lang,
            `Length of the foot: ${s.footFromCm.toFixed(0)} cm at the start, ${s.footToCm.toFixed(0)} cm at the landing`,
            `पैर की लंबाई: शुरू में ${s.footFromCm.toFixed(0)} सेमी, उतरने पर ${s.footToCm.toFixed(0)} सेमी`,
          ),
        ]),
  ];
}
