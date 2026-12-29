// @ts-nocheck
// The A4 picker: the sheets the camera finds in its picture, and the dot that snaps onto one.
import { frameSource as camSrcOf } from "../camera/camWorld.js";
import { errText, logOnce } from "../shared/log.js";
import { agree } from "../vision/sheet/a4Detect.js";
import { findA4 } from "../vision/sheet/a4Find.js";
import { sheetPlane } from "../vision/sheet/a4Plane.js";
import { pickByOrder } from "../vision/sheet/liveA4.js";
import { clampToPicture } from "../vision/sheet/scalePick.js";

/**
 * The picker looks at the same size of picture as the live look (540 px, 960 for the broad jump: at the full 720 px
 * the edge search missed a sheet the live look found); the sides are measured to a fraction of a pixel either way. The
 * edge search first, the others only if it finds nothing (all three took about 3 s a picture on a phone).
 */
const LOOK_WIDTH = 540;
/** A dot let go this near to a found end (share of the picture's width) jumps onto it. */
const SNAP_SHARE = 0.03;
/** Find: so many pictures must agree, taken so far apart. */
const FIND_PICTURES = 3;
const FIND_EVERY_MS = 150;

const middle = ([a, b]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Looks at the live picture, made small. `find` gives the sheets in small pixels; `k` makes them picture pixels. */
function smallPicture(p) {
  const w = Math.min(p.W, LOOK_WIDTH);
  const h = Math.round((w * p.H) / p.W);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const find = () => {
    ctx.drawImage(camSrcOf(p.cap.videoEl), 0, 0, w, h);
    return findA4(sheetPlane(ctx.getImageData(0, 0, w, h).data, w * h), w, h);
  };
  return { w, k: p.W / w, find };
}

/** The sheets in the picture now, for the rings the dots snap onto. */
export function loadSheets(p) {
  if (!p.sheetMode || !p.cap.videoEl.videoWidth) return;
  try {
    const small = smallPicture(p);
    const big = e => ({ x: e.x * small.k, y: e.y * small.k });
    p.sheets = small.find().map(c => ({ ends: c.ends.map(big), corners: c.corners.map(big) }));
  } catch (err) {
    logOnce("warn", "SHEET_CANDIDATES_FAILED", { message: errText(err) });
  }
}

/** The nearest found end, or the point itself when none is near. */
export function snapTo(p, point) {
  let best = null;
  let nearest = SNAP_SHARE * p.W;
  for (const end of p.sheets.flatMap(s => s.ends)) {
    const d = Math.hypot(end.x - point.x, end.y - point.y);
    if (d > nearest) continue;
    nearest = d;
    best = end;
  }
  return best ? { x: best.x, y: best.y } : point;
}

/** The outline of the found sheet the two dots lie on. */
export function outlineAt(p) {
  const at = middle(p.pts);
  const far = s => Math.hypot(middle(s.ends).x - at.x, middle(s.ends).y - at.y);
  const best = p.sheets.slice().sort((a, b) => far(a) - far(b))[0];
  return best ? best.corners : null;
}

/** The two ends of the sheet, from three pictures of the live camera (src/vision/sheet/a4Detect.js), or null. */
export async function findEnds(p) {
  const small = smallPicture(p);
  const seen = [];
  for (let i = 0; i < FIND_PICTURES; i++) {
    const sheet = pickByOrder(small.find().map(c => ({ ...c, mid: middle(c.ends) })));
    if (sheet) seen.push(sheet);
    await new Promise(res => setTimeout(res, FIND_EVERY_MS));
  }
  const inPicture = e => clampToPicture(e, p.W, p.H);
  const same = seen.length === FIND_PICTURES ? agree(seen, small.w) : null;
  if (same) return same.ends.map(e => inPicture({ x: e.x * small.k, y: e.y * small.k }));
  // not confirmed in three pictures here, but the live look holds the sheet: the dots go onto it
  const lock = p.cap.liveSt.lock;
  return lock ? lock.ends.map(e => inPicture({ x: e.x, y: e.y })) : null;
}
