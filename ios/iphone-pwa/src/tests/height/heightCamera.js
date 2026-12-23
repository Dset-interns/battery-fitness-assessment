// Height, on the live camera picture: the ground line (where it is, which one is shown), the sheet's outline, and the once-a-second log of numbers.
// The page passes what it knows (landmarks, the sensor, what is saved) and a canvas; nothing here reads a sensor, a clock, the page or the storage.
import { heelPoint, groundSlope, floorGapCm } from "./heightFrame.js";

/** @typedef {{x: number, y: number, slope: number, at: number, manual: boolean}} GroundLine  passes through (x, y), `slope` rows down per column right */
/** A line found at the heels is shown while the heels were seen within this long (ms). Own design. */
export const GROUND_FRESH_MS = 1000;
/** A line set by hand is kept this long (ms). */
export const GROUND_MANUAL_MS = 2 * 60 * 60 * 1000;

/**
 * The row set by hand, if it still holds: same picture size, same session, not too old, and the phone not moved. Lines saved before 23 Dec 2026 (no v: 2)
 * could be a stray touch and are not used.
 * @param {{v?: number, y: number, frameH: number, at: number, session: string}|null|undefined} saved
 * @param {{H: number, session: string, nowMs: number, moved: boolean}} now
 * @returns {number|null}
 */
export function manualGroundY(saved, now) {
  return saved && saved.v === 2 && saved.frameH === now.H && saved.session === now.session && now.nowMs - saved.at < GROUND_MANUAL_MS && !now.moved ? saved.y : null;
}

/**
 * The ground line after this frame: the one set by hand, else the floor under the model's heel points (the row the measurement uses as the sole), in the
 * direction of the floor from the phone's sideways lean. It follows the heels whether or not the posture passes.
 * @param {GroundLine|null} prev
 * @param {{lm: any[], W: number, H: number, cmPerPx: number, heelCm: number, rollDeg: number|null, manualY: number|null, nowMs: number}} f  cmPerPx: 0 with no sheet
 * @returns {GroundLine|null}
 */
export function nextGround(prev, f) {
  const slope = groundSlope(f.rollDeg), h = heelPoint(f.lm, f.W, f.H);
  if (f.manualY !== null) return { x: f.W / 2, y: f.manualY, slope, at: f.nowMs, manual: true };
  if (h) return { x: h.x, y: h.y + (f.cmPerPx > 0 ? f.heelCm / f.cmPerPx : 0), slope, at: f.nowMs, manual: false };
  return groundShown(prev && !prev.manual ? prev : null, f.nowMs);
}

/** The line to show now: one from the heels only while they are being seen. @param {GroundLine|null} line @param {number} nowMs @returns {GroundLine|null} */
export const groundShown = (line, nowMs) => (line && (line.manual || nowMs - line.at < GROUND_FRESH_MS) ? line : null);

/** The line's row at a column. @param {GroundLine} l @param {number} x */
export const groundRowAt = (l, x) => l.y + l.slope * (x - l.x);

/** @param {CanvasRenderingContext2D} ctx */
const white = ctx => { ctx.strokeStyle = "#FFFFFF"; ctx.fillStyle = "#FFFFFF"; ctx.lineWidth = 3; ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 3; };

/** Draws the ground line across the picture, dashed unless set by hand. @param {CanvasRenderingContext2D} ctx @param {GroundLine} l @param {number} W */
export function drawGround(ctx, l, W) {
  ctx.save(); white(ctx); ctx.setLineDash(l.manual ? [] : [12, 8]);
  ctx.beginPath(); ctx.moveTo(0, groundRowAt(l, 0)); ctx.lineTo(W, groundRowAt(l, W)); ctx.stroke(); ctx.restore();
}

/**
 * Draws the sheet: its outline with a dot at each corner, or a line along its length when only the two ends are known. No words on the picture.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ends?: Array<{x: number, y: number}>|null, corners?: Array<{x: number, y: number}>|null, frameW?: number, frameH?: number}} c  the saved scale
 * @param {number} W @param {number} H @param {boolean} moved  the phone moved: dashed
 */
export function drawSheet(ctx, c, W, H, moved) {
  const sx = W / (c.frameW || W), sy = H / (c.frameH || H), four = Array.isArray(c.corners) && c.corners.length === 4;
  const pts = (four ? c.corners : c.ends) || []; if (pts.length < 2) return;
  ctx.save(); white(ctx); if (moved) ctx.setLineDash([8, 6]);
  ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x * sx, q.y * sy) : ctx.moveTo(q.x * sx, q.y * sy))); if (four) ctx.closePath(); ctx.stroke();
  if (four) { ctx.setLineDash([]); for (const q of pts) { ctx.beginPath(); ctx.arc(q.x * sx, q.y * sy, 7, 0, Math.PI * 2); ctx.fill(); } }
  ctx.restore();
}

/** @param {number|null|undefined} v @param {number} [d] */
const r = (v, d = 0) => (typeof v === "number" && Number.isFinite(v) ? Number(v.toFixed(d)) : null);
/**
 * One line of the numbers-only log (the phone keeps the last 20): where the head top and sole were, the scale, the tilt, and `gap`, the heel's height above the
 * floor worked out from the ground plane, to check HEEL_ABOVE_FLOOR_CM on more people.
 * @param {{ev: Record<string, any>, lm: any[], W: number, H: number, cam: {horizonY: number, fPx: number}|null, toeY: (x0: number, x1: number, from: number, to: number) => number|null,
 *   pitchUp: number|null, scaleState: string, refPx: number, atMs: number}} a  toeY: the end of the body outline between two columns and rows
 */
export function soleLogLine(a) {
  const { ev, lm, W, H, cam } = a, h = heelPoint(lm, W, H);
  let gap = null;
  if (h && cam) {
    const xs = [27, 28, 29, 30, 31, 32].map(i => lm[i].x * W), toe = a.toeY(Math.min(...xs) - 0.02 * W, Math.max(...xs) + 0.02 * W, h.y, h.y + 0.12 * H);
    if (toe !== null) gap = floorGapCm({ heelY: h.y, toeY: toe, horizonY: cam.horizonY, distCm: cam.fPx * ev.cmPerPx, cmPerPx: ev.cmPerPx });
  }
  return { at: a.atMs, H, vertexY: r(ev.vertexY), soleY: r(ev.soleY), soleLmY: r(ev.soleLmY), floorY: r(ev.soleFloorY), gap: r(gap, 1), cmPerPx: r(ev.cmPerPx, 4), cm: r(ev.cm, 1), camPitchUp: r(a.pitchUp, 2), cst: a.scaleState, refPx: r(a.refPx, 1), noseY: r(ev.noseY) };
}
