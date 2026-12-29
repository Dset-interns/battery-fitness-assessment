// Height, on the live camera picture: the ground line (where it is, which one is shown), the sheet's outline, and
// the once-a-second log of numbers. The page passes what it knows (landmarks, the sensor, what is saved) and a
// canvas; nothing here reads a sensor, a clock, the page or the storage.
import { floorGapCm, groundSlope, heelPoint } from "./measure.js";
import { shapeOk } from "./sheetShape.js";

/**
 * @typedef {{x: number, y: number, slope: number, at: number, manual: boolean, foot?: boolean}} GroundLine
 *   passes through (x, y), `slope` rows down per column right; foot: where the wall meets the floor
 */
/** A line found at the heels is shown while the heels were seen within this long (ms). Own design. */
export const GROUND_FRESH_MS = 1000;

/** A line set by hand is kept this long (ms). */
export const GROUND_MANUAL_MS = 2 * 60 * 60 * 1000;

/**
 * The row set by hand, if it still holds: same picture size, same session, not too old, and the phone not
 * moved. Lines saved before 23 Dec 2026 (no v: 2) could be a stray touch and are not used.
 * @param {{v?: number, y: number, frameH: number, at: number, session: string}|null|undefined} saved
 * @param {{H: number, session: string, nowMs: number, moved: boolean}} now
 * @returns {number|null}
 */
export function manualGroundY(saved, now) {
  return saved &&
    saved.v === 2 &&
    saved.frameH === now.H &&
    saved.session === now.session &&
    now.nowMs - saved.at < GROUND_MANUAL_MS &&
    !now.moved
    ? saved.y
    : null;
}

/**
 * The ground line after this frame: the one set by hand, else the line where the wall meets the floor
 * (wallFoot.js), else the floor under the model's heel points (the row the measurement uses as the sole), in
 * the direction of the floor from the phone's sideways lean. It follows the heels whether or not the posture
 * passes.
 * @param {GroundLine|null} prev
 * @param {{lm: any[], W: number, H: number, cmPerPx: number, heelCm: number, rollDeg: number|null, manualY:
 *   number|null, nowMs: number, foot?: {y: number, slope: number}|null}} f cmPerPx: 0 with no sheet; foot: that
 *   line, its row at the heels' column
 * @returns {GroundLine|null}
 */
export function nextGround(prev, f) {
  const slope = groundSlope(f.rollDeg);
  const h = heelPoint(f.lm, f.W, f.H);
  if (f.manualY !== null) return { x: f.W / 2, y: f.manualY, slope, at: f.nowMs, manual: true };
  if (h && f.foot) return { x: h.x, y: f.foot.y, slope: f.foot.slope, at: f.nowMs, manual: false, foot: true };
  if (h) return { x: h.x, y: h.y + (f.cmPerPx > 0 ? f.heelCm / f.cmPerPx : 0), slope, at: f.nowMs, manual: false };
  return groundShown(prev && !prev.manual ? prev : null, f.nowMs);
}

/**
 * The line to show now: one from the heels only while they are being seen.
 * @param {GroundLine|null} line
 * @param {number} nowMs
 * @returns {GroundLine|null}
 */
export const groundShown = (line, nowMs) => (line && (line.manual || nowMs - line.at < GROUND_FRESH_MS) ? line : null);

/** The line's row at a column. @param {GroundLine} l @param {number} x */
export const groundRowAt = (l, x) => l.y + l.slope * (x - l.x);

/** @param {CanvasRenderingContext2D} ctx */
const white = ctx => {
  ctx.strokeStyle = "#fff";
  ctx.fillStyle = "#fff";
  ctx.lineWidth = 3;
  ctx.shadowColor = "rgba(0,0,0,.45)";
  ctx.shadowBlur = 3;
};

/**
 * Draws the ground line across the picture, dashed unless set by hand.
 * @param {CanvasRenderingContext2D} ctx
 * @param {GroundLine} l
 * @param {number} W
 */
export function drawGround(ctx, l, W) {
  ctx.save();
  white(ctx);
  ctx.setLineDash(l.manual ? [] : [12, 8]);
  ctx.beginPath();
  ctx.moveTo(0, groundRowAt(l, 0));
  ctx.lineTo(W, groundRowAt(l, W));
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws the sheet: its outline with a dot at each corner, or a line along its length when only the two ends are
 * known. No words on the picture.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ends?: Array<{x: number, y: number}>|null, corners?: Array<{x: number, y: number}>|null, frameW?:
 *   number, frameH?: number}} c the saved scale
 * @param {number} W @param {number} H @param {boolean} moved the phone moved: dashed
 */
export function drawSheet(ctx, c, W, H, moved) {
  const sx = W / (c.frameW || W);
  const sy = H / (c.frameH || H);
  const four = Array.isArray(c.corners) && c.corners.length === 4;
  const pts = (four ? c.corners : c.ends) || [];
  if (pts.length < 2) return;
  ctx.save();
  white(ctx);
  if (moved) ctx.setLineDash([8, 6]);
  ctx.beginPath();
  pts.forEach((q, i) => (i ? ctx.lineTo(q.x * sx, q.y * sy) : ctx.moveTo(q.x * sx, q.y * sy)));
  if (four) ctx.closePath();
  ctx.stroke();
  if (four) {
    ctx.setLineDash([]);
    for (const q of pts) {
      ctx.beginPath();
      ctx.arc(q.x * sx, q.y * sy, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** @param {number|null|undefined} v @param {number} [d] */
const r = (v, d = 0) => (typeof v === "number" && Number.isFinite(v) ? Number(v.toFixed(d)) : null);

/**
 * One line of the numbers-only log (the phone keeps the last 20): where the head top and sole were, the scale,
 * the tilt, and `gap`, the heel's height above the floor worked out from the ground plane, to check
 * HEEL_ABOVE_FLOOR_CM on more people.
 * @param {{ev: Record<string, any>, lm: any[], W: number, H: number, cam: {horizonY: number, fPx: number}|null,
 *   toeY: (x0: number, x1: number, from: number, to: number) => number|null, pitchUp: number|null, scaleState:
 *   string, refPx: number, atMs: number}} a toeY: the end of the body outline between two columns and rows
 */
export function soleLogLine(a) {
  const { ev, lm, W, H, cam } = a;
  const h = heelPoint(lm, W, H);
  let gap = null;
  if (h && cam) {
    const xs = [27, 28, 29, 30, 31, 32].map(i => lm[i].x * W);
    const toe = a.toeY(Math.min(...xs) - 0.02 * W, Math.max(...xs) + 0.02 * W, h.y, h.y + 0.12 * H);
    if (toe !== null)
      gap = floorGapCm({
        heelY: h.y,
        toeY: toe,
        horizonY: cam.horizonY,
        distCm: cam.fPx * ev.cmPerPx,
        cmPerPx: ev.cmPerPx,
      });
  }
  return {
    at: a.atMs,
    H,
    vertexY: r(ev.vertexY),
    soleY: r(ev.soleY),
    soleLmY: r(ev.soleLmY),
    floorY: r(ev.soleFloorY),
    gap: r(gap, 1),
    cmPerPx: r(ev.cmPerPx, 4),
    cm: r(ev.cm, 1),
    camPitchUp: r(a.pitchUp, 2),
    cst: a.scaleState,
    refPx: r(a.refPx, 1),
    noseY: r(ev.noseY),
  };
}

/**
 * The phone may lean this much up or down, and sideways, before Done is refused (degrees). A tilt is corrected,
 * but the sensor is only good to about a degree and each degree left over can move a height by a centimetre.
 * Own design, tune from the field.
 */
export const SETUP_PITCH_MAX_DEG = 5;
export const SETUP_ROLL_MAX_DEG = 3;

/** The sheet may be this far off upright (degrees), after the phone's own lean is taken out. Own design. */
export const SHEET_PLUMB_MAX_DEG = 4;

/**
 * What is wrong with the set-up, or null: the phone leans, or the sheet is not flat and upright (field test 23
 * Dec 2026: a sheet propped on a chair behind the student read 168 cm for 152). How far the sheet is from the
 * student cannot be seen in one picture.
 * @param {{pitchUp: number|null, rollDeg: number|null, corners?: Array<{x: number, y: number}>|null, shape?:
 *   number|null}} a corners: in order round the sheet; shape: sheetShape() of the sheet seen now
 * @returns {"phone"|"sheet"|null}
 */
export function setupProblem({ pitchUp, rollDeg, corners, shape }) {
  if (
    (pitchUp !== null && Math.abs(pitchUp) > SETUP_PITCH_MAX_DEG) ||
    (rollDeg !== null && Math.abs(rollDeg) > SETUP_ROLL_MAX_DEG)
  )
    return "phone";
  if (typeof shape === "number" && !shapeOk(shape)) return "sheet";
  if (!Array.isArray(corners) || corners.length !== 4) return null;
  const side = (/** @type {number} */ i) => {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    return { dx: b.x - a.x, dy: b.y - a.y, len: Math.hypot(b.x - a.x, b.y - a.y) };
  };
  const s = [0, 1, 2, 3].map(side);
  const even = s[0].len + s[2].len > s[1].len + s[3].len;
  const L = even ? [s[0], s[2]] : [s[1], s[3]];
  const K = even ? [s[1], s[3]] : [s[0], s[2]];
  if (!(K[0].len + K[1].len > 0)) return null;
  // of the long sides, top to the right = +
  const lean = L.reduce((t, q) => t + (Math.atan(-q.dx / (q.dy || 1e-6)) * 90) / Math.PI, 0);
  // the room's upright in the picture leans as the floor does
  const phone = (Math.atan(groundSlope(rollDeg)) * 180) / Math.PI;
  return Math.abs(lean - phone) > SHEET_PLUMB_MAX_DEG ? "sheet" : null;
}
