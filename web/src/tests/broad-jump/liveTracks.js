// @ts-nocheck
// Broad jump, live reading: the scale, the smoothed paths of the feet and hips, and where in the recording the jump is.
import { median, medianFilter } from "../../shared/numeric.js";
import { compareScales, pickBroadScale, standingStaturePx } from "../../vision/bodyScale.js";
import { bodyGroundCmPerPx } from "../../vision/groundPlane.js";

/** The body scale at the feet with the phone's tilt taken out; null without the camera's numbers. */
function groundScale(cam, heightCm, stand) {
  if (!cam || !heightCm || !stand || !Number.isFinite(stand.headY) || !Number.isFinite(stand.soleY)) return null;
  const { fPx, pitchUp: pitchUpDeg, H } = cam;
  return bodyGroundCmPerPx({ heightCm, headY: stand.headY, footY: stand.soleY, fPx, pitchUpDeg, H });
}

/**
 * The scale, chosen by the assessor (opts.scaleMode, src/vision/bodyScale.js pickBroadScale): "height" (the page's
 * default) takes the body scale, "a4" the sheet; the other one, or the leg as 47.5% of the stature (Winter 2009), is
 * the stand-in, amber with a reason. The body scale: the athlete standing still and straight, their camera-measured
 * height of this session over their height in pixels.
 */
export function broadScale(ok, calib, opts, who) {
  const c = opts.camera;
  const cam = c && Number.isFinite(c.fPx) && Number.isFinite(c.pitchUp) && c.H > 0 ? c : null;
  const sheetCmPerPx = calib && calib.cmPerPx ? calib.cmPerPx : null;
  const stand = standingStaturePx(ok, Infinity);
  const groundCmPerPx = groundScale(cam, who.bodyHeightCm, stand);
  const body = compareScales({ heightCm: who.bodyHeightCm, stand, sheetCmPerPx, groundCmPerPx });
  const legPx = median(ok.map(f => f.legLengthPx || 220));
  const pick = pickBroadScale({
    mode: opts.scaleMode === "height" ? "height" : "a4",
    bodyCmPerPx: body.bodyCmPerPx,
    sheetCmPerPx,
    legCmPerPx: (0.475 * who.refHeightCm) / Math.max(50, legPx),
    heightGreen: who.heightGreen,
  });
  return { cam, groundCmPerPx, body, pick };
}

/** The paths over the frames, single wrong frames taken out. */
export function smoothTracks(ok) {
  const smooth = read => medianFilter(ok.map(read), 3);
  return {
    ankX: smooth(f => f.ankX),
    hipX: smooth(f => f.hipX),
    footY: smooth(f => f.footY),
    spreadX: smooth(f => f.ankleSpreadX || 0),
    knee: smooth(f => f.kneeDeg || 170),
  };
}

/** The fastest move of the hips after the first stand: walking into place before it is not taken for the jump. */
function fastestMove(ok, hipX, cmPerPx, firstStand) {
  const speeds = new Float32Array(ok.length);
  let peak = 0;
  let at = Math.floor(ok.length / 2);
  for (let i = 1; i < ok.length; i++) {
    const dtSec = Math.max(0.016, (ok[i].t - ok[i - 1].t) / 1000.0);
    const v = (Math.abs(hipX[i] - hipX[i - 1]) * cmPerPx) / dtSec;
    speeds[i] = v;
    if (ok[i].t >= firstStand && v > peak) {
      peak = v;
      at = i;
    }
  }
  return { speeds, peak, at };
}

/** Take-off and landing, the frames before and after, and how far the body moved. */
export function findJump(ok, tracks, cmPerPx, standEnds) {
  const { ankX, hipX } = tracks;
  const n = ok.length;
  // the guide's stands: their ends, in frame time
  const stands = Array.isArray(standEnds) ? standEnds.filter(Number.isFinite) : [];
  const { speeds, peak, at } = fastestMove(ok, hipX, cmPerPx, stands.length ? Math.min(...stands) : -Infinity);
  const slow = Math.max(35.0, peak * 0.25);
  let takeIdx = at;
  while (takeIdx > 1 && speeds[takeIdx - 1] >= slow) takeIdx--;
  let landIdx = at;
  while (landIdx < n - 2 && speeds[landIdx + 1] >= slow) landIdx++;

  const preStart = Math.max(0, takeIdx - 12);
  const preEnd = Math.max(preStart + 2, takeIdx);
  const postStart = Math.min(n - 2, landIdx);
  const postEnd = Math.min(n, landIdx + 12);
  const travel = x => median(x.slice(postStart, postEnd)) - median(x.slice(preStart, preEnd));
  const hips = travel(hipX);
  return {
    ...{ stands, peakCmPerSec: peak, takeIdx, landIdx, preStart, preEnd, postStart, postEnd },
    dir0: hipX[landIdx] >= hipX[takeIdx] ? 1 : -1,
    dir: hips >= 0 ? 1 : -1,
    ankTravelCm: Math.abs(travel(ankX)) * cmPerPx,
    hipTravelCm: Math.abs(hips) * cmPerPx,
  };
}
