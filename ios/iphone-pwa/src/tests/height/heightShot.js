// Height: a picture of the measurement with its lines, so a person can check them by eye (owner request 24 Dec 2026). About once a second while recording, the very picture the body
// was found in is kept with the head line, the ground line, the heel points and the sheet's outline drawn on it; the one whose height is nearest the result is stored beside the
// video, on this phone only, under the same athlete (so it is deleted with them). It is never sent anywhere.

import { kBack } from "../../ui/kit.js";

/** A picture is kept this often (ms), and at most this many. Own design: turning a picture into a JPEG takes time the measuring needs. */
export const SHOT_EVERY_MS = 1000, SHOT_MAX = 30, SHOT_QUALITY = 0.92;

/** @typedef {{x: number, y: number}} Pt */
/** @typedef {{topY: number, groundY: number, slope: number, bodyX: number, heels: Pt[], corners: Pt[]|null, cm: number}} ShotLines  slope: the ground line's, rows down per column right */

/** Thin lines, so the edge under them can still be judged. @param {any} ctx @param {number} W @param {ShotLines} s @param {{head: string, ground: string}} words */
export function drawShot(ctx, W, s, words) {
  const line = (/** @type {string} */ c, /** @type {number[]} */ p) => { ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[2], p[3]); ctx.stroke(); };
  const tag = (/** @type {string} */ c, /** @type {string} */ w, /** @type {number} */ x, /** @type {number} */ y) => { ctx.fillStyle = c; ctx.fillText(w, x, y); };
  ctx.save(); ctx.font = "600 20px sans-serif"; ctx.shadowColor = "rgba(0,0,0,.8)"; ctx.shadowBlur = 3;
  line("#FF5A4E", [0, s.topY, W, s.topY]); tag("#FF5A4E", words.head, 10, s.topY - 8);
  const gy = (/** @type {number} */ x) => s.groundY + s.slope * (x - s.bodyX);
  line("#3BE08A", [0, gy(0), W, gy(W)]); tag("#3BE08A", words.ground, 10, gy(0) + 24);
  for (const h of s.heels) { ctx.strokeStyle = "#3BE08A"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(h.x, h.y, 6, 0, Math.PI * 2); ctx.stroke(); }
  if (s.corners && s.corners.length === 4) { const c = s.corners; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; line("#00E5FF", [a.x, a.y, b.x, b.y]); } tag("#00E5FF", "A4", Math.min(...c.map(p => p.x)), Math.min(...c.map(p => p.y)) - 8); }
  ctx.restore();
}

/**
 * @param {() => any} makeCanvas  a new canvas
 * @returns {{due: (nowMs: number) => boolean, grab: (src: any, W: number, H: number, nowMs: number) => any, keep: (s: ShotLines & Record<string, any>, words: {head: string, ground: string}) => void,
 *   nearest: (cm: number|null) => Promise<{blob: Blob, s: ShotLines & Record<string, any>}|null>, reset: () => void}}
 *   grab: puts the picture on a canvas and returns it, for the body model to read, so the lines belong to exactly that picture; keep: draws the lines on it and stores it
 */
export function createShots(makeCanvas) {
  /** @type {Array<{s: ShotLines & Record<string, any>, blob: Promise<Blob|null>}>} */ let shots = [];
  /** @type {any} */ let cv = null;
  let at = -Infinity;
  return {
    due: now => now - at >= SHOT_EVERY_MS && shots.length < SHOT_MAX,
    grab(src, W, H, now) { at = now; cv = makeCanvas(); cv.width = W; cv.height = H; cv.getContext("2d").drawImage(src, 0, 0, W, H); return cv; },
    keep(s, words) {
      const c = cv; cv = null; if (!c) return;
      drawShot(c.getContext("2d"), c.width, s, words);
      shots.push({ s, blob: new Promise(ok => c.toBlob(ok, "image/jpeg", SHOT_QUALITY)) });
    },
    async nearest(cm) {
      if (!shots.length) return null;
      const best = cm === null ? shots[shots.length - 1] : shots.reduce((a, b) => (Math.abs(b.s.cm - cm) < Math.abs(a.s.cm - cm) ? b : a)), blob = await best.blob;
      return blob ? { blob, s: best.s } : null;
    },
    reset() { shots = []; cv = null; at = -Infinity; },
  };
}

/** The page that shows it: the picture (a tap makes it bigger), the sum under it, and a button to save it on the phone. @param {{lang: string, lines: string[], esc: (s: string) => string}} d */
export function shotHtml({ lang, lines, esc }) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (lang === "hi" ? hi : en);
  return `<div class="shot-bar">${kBack(L("Close", "बंद करें"), { id: "shotClose" })}<button type="button" class="k-btn k-plain" id="shotSave">${L("Save picture", "तस्वीर सहेजें")}</button></div>
<div class="shot-pic" id="shotPic"><img id="shotImg" alt="${L("The measured picture with the head line, the ground line and the A4 sheet", "सिर की रेखा, ज़मीन की रेखा और A4 शीट वाली मापी गई तस्वीर")}"></div>
<div class="shot-sum">${lines.map(x => `<p>${esc(x)}</p>`).join("")}<p class="shot-hint">${L("Tap the picture to make it bigger.", "तस्वीर बड़ी करने के लिए उस पर टैप करें।")}</p></div>`;
}
export const SHOT_CSS = `.shot{position:fixed;inset:0;z-index:200;background:#111318;color:#fff;display:flex;flex-direction:column;padding-top:var(--st,0px);padding-bottom:var(--sb,0px)}
.shot-bar{display:flex;justify-content:space-between;gap:10px;padding:10px 16px}.shot-bar{align-items:center}.shot-bar .k-btn{height:44px}
.shot-pic{flex:1;min-height:0;overflow:auto;text-align:center}.shot-pic img{height:100%;max-width:100%;object-fit:contain}
.shot-pic.big{text-align:left}.shot-pic.big img{height:auto;width:300%;max-width:none}
.shot-pic.tall img{height:auto;width:100%}.shot-pic.tall.big img{width:200%}
.shot-sum{padding:12px 16px;font-size:var(--t-s);line-height:1.45}.shot-sum p{margin:0}.shot-hint{color:#E3E5E8;margin-top:6px!important;font-size:var(--t-s)}`;
