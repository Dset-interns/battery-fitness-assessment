// Standing Broad Jump, KHOJ Test 5: "The athlete stands behind a line marked on the ground with feet slightly
// apart." and "The measurement is taken from take- off line to the nearest point of contact on the landing (back
// of the heels)."
//
// The assessor taps the take-off line on the screen (the same tap as the 30 m lines). These are the pure parts:
// where that line is on the first recorded frame, and what the take-off line, the lead toe at take-off and the
// rear heel at landing say together. A check that cannot be done is amber with a reason; only a toe clearly over
// the line is a rejection (a foul). Nothing is silently replaced.
//
// Pure: no DOM, no clock.
import { pct } from "../../shared/numeric.js";
import { medianOf } from "./takeOffLine.js";

/**
 * @typedef {{status: "ok"|"not_set"|"unverified", xPx: number|null}} TakeOffLine the line on the first recorded
 *   frame, in frame pixels
 */

/**
 * Stepping or falling backward after landing is judged only in the first BJ_STEPBACK_WINDOW_MS after the
 * landing frame: the walk back to the line after a jump is normal and must not cost the attempt (reject audit
 * B4). Own design, invented, tune from calibration (docs/development/TUNABLES.md).
 */
export const BJ_STEPBACK_WINDOW_MS = 1500;

/**
 * The rear ankle further back than this (cm) than where it landed, for a sustained share of the window, is the
 * foul BJ_STEPPED_BACK. The old fixed limit, kept; invented, tune from calibration.
 */
export const BJ_STEPBACK_REJECT_CM = 15;

/**
 * From this (cm) up to the reject limit the result is amber BJ_STEPBACK_UNSURE with the distance, never a foul.
 * Invented, tune from calibration.
 */
export const BJ_STEPBACK_AMBER_CM = 8;

/**
 * The window is judged on the rear ankle at this percentile in the direction of travel (the 10th: the ankle was
 * at least this far back in 10 % of the window, about 150 ms, so one noisy frame or a few cannot reject).
 * Invented, tune from calibration.
 */
export const BJ_STEPBACK_PCT = 0.1;

/**
 * A window with fewer frames than this (the clip ends too soon after landing) is not judged at all: no foul, no
 * reason. Invented, tune from calibration.
 */
export const BJ_STEPBACK_MIN_FRAMES = 10;

/**
 * The take-off place is the ankle in the last BJ_TAKEOFF_PLACE_MS before take-off, not a median over a fixed
 * number of frames: at a low analysis frame rate 12 frames span over a second of walking (CTO gate of the 13
 * Dec freeze, T1). Own design, invented, tune from calibration.
 */
export const BJ_TAKEOFF_PLACE_MS = 250;

/**
 * The landing place is the ankle in the first BJ_LANDING_PLACE_MS from the landing frame (at least 2 frames
 * when the recording has them): the position the athlete landed in, before any settling or balance step, so
 * that a forward step after landing is not read as a step back (CTO T2). Own design, invented, tune from
 * calibration.
 */
export const BJ_LANDING_PLACE_MS = 150;

/**
 * A place is the median of at least this many frames when the recording has them (a 2-frame median is a mean:
 * senior review of T1/T2). Own design.
 */
export const BJ_PLACE_MIN_FRAMES = 3;

/**
 * ... but never reaches further than this from the take-off or landing frame (a gap in the recording must not
 * pull in a far-away frame). Own design.
 */
export const BJ_PLACE_MAX_GAP_MS = 400;

/** @param {number[]} v @returns {number} the median (NaN when empty) */
const med = v => {
  const s = v.filter(Number.isFinite).sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : 0.5 * (s[m - 1] + s[m])) : NaN;
};

/**
 * Where the athlete took off from: the median ankle x of the frames within BJ_TAKEOFF_PLACE_MS before the
 * take-off frame, at least BJ_PLACE_MIN_FRAMES of them when the recording has them (within
 * BJ_PLACE_MAX_GAP_MS), and at least the frame just before it.
 * @param {number[]} ankX the (smoothed) ankle x per frame (px) @param {number[]} tMs the frame times @param
 *   {number} takeIdx the take-off frame
 * @returns {number} px; the take-off frame's own value when there is no earlier frame
 */
export function takeOffPlace(ankX, tMs, takeIdx) {
  if (takeIdx <= 0) return ankX[Math.max(0, takeIdx)];
  /** @type {number[]} */ const v = [];
  for (
    let i = takeIdx - 1;
    i >= 0 &&
    (tMs[takeIdx] - tMs[i] <= BJ_TAKEOFF_PLACE_MS || v.length < BJ_PLACE_MIN_FRAMES) &&
    tMs[takeIdx] - tMs[i] <= BJ_PLACE_MAX_GAP_MS;
    i--
  )
    v.push(ankX[i]);
  return med(v);
}

/**
 * Where the athlete landed: the median ankle x of the frames within BJ_LANDING_PLACE_MS from the landing frame
 * (the landing frame included; at least BJ_PLACE_MIN_FRAMES if there are, within BJ_PLACE_MAX_GAP_MS).
 * @param {number[]} ankX @param {number[]} tMs @param {number} landIdx @returns {number}
 */
export function landingPlace(ankX, tMs, landIdx) {
  /** @type {number[]} */ const v = [];
  for (
    let i = landIdx;
    i < ankX.length &&
    (tMs[i] - tMs[landIdx] <= BJ_LANDING_PLACE_MS || v.length < BJ_PLACE_MIN_FRAMES) &&
    tMs[i] - tMs[landIdx] <= BJ_PLACE_MAX_GAP_MS;
    i++
  )
    v.push(ankX[i]);
  return med(v);
}

/**
 * Did the athlete step back after landing, judged on sustained evidence in a window after landing (rule 2a:
 * never one frame).
 * @param {{ankX: number[], tMs: number[], landIdx: number, dir: 1|-1, cmPerPx: number}} a ankX: the (smoothed)
 *   ankle x per frame (px); tMs: the frame times; landIdx: the landing frame; dir: the direction of travel. The
 *   reference is where the athlete landed (landingPlace: the first BJ_LANDING_PLACE_MS), not where the legs
 *   settled, so a forward balance step is not a step back (CTO T2)
 * @returns {{state: "none"|"unsure"|"foul", cm: number}} cm: how far back the BJ_STEPBACK_PCT-th percentile of
 *   the window was (0 when none)
 */
export function assessStepBack({ ankX, tMs, landIdx, dir, cmPerPx }) {
  const t0 = tMs[landIdx];
  const refX = landingPlace(ankX, tMs, landIdx);
  /** @type {number[]} */
  const back = [];
  for (let i = landIdx; i < ankX.length && tMs[i] - t0 <= BJ_STEPBACK_WINDOW_MS; i++) {
    const b = (refX - ankX[i]) * dir * cmPerPx;
    if (Number.isFinite(b)) back.push(b);
  }
  if (back.length < BJ_STEPBACK_MIN_FRAMES) return { state: "none", cm: 0 };
  const cm = pct(back, 1 - BJ_STEPBACK_PCT);
  if (cm > BJ_STEPBACK_REJECT_CM) return { state: "foul", cm };
  if (cm >= BJ_STEPBACK_AMBER_CM) return { state: "unsure", cm };
  return { state: "none", cm: Math.max(0, cm) };
}

/**
 * A preliminary walk-up or run-up is judged in the BJ_WALKUP_WINDOW_MS just before take-off, never against the
 * start of the clip (the athlete is often still stepping to the line or settling the feet when the recording
 * starts: reject audit B2). Own design, invented, tune from calibration.
 */
export const BJ_WALKUP_WINDOW_MS = 1500;

/**
 * The ankle moving forward more than this (cm) to its take-off place, for the share below of the window, is the
 * foul BJ_WALKUP. The old fixed limit, kept; invented, tune from calibration.
 */
export const BJ_WALKUP_REJECT_CM = 25;

/**
 * From this (half the limit, cm) up to the reject limit the result is amber BJ_WALKUP_UNSURE with the distance,
 * never a foul. Invented, tune from calibration.
 */
export const BJ_WALKUP_AMBER_CM = 12.5;

/**
 * The share of the window the move must last for, so that one noisy frame or a short shift cannot reject (the
 * audit's 60 %). Invented, tune from calibration.
 */
export const BJ_WALKUP_SHARE = 0.6;

/**
 * A window with fewer frames than this (the recording starts at the jump) is not judged: no foul, no reason.
 * The old rule needed 4; invented, tune from calibration.
 */
export const BJ_WALKUP_MIN_FRAMES = 5;

/**
 * Did the athlete walk or run up to the take-off place, judged on a sustained share of the window before
 * take-off (rule 2a: never one frame)? The move at a frame is how far forward the ankle then was behind its
 * take-off place; the move of the window is the one that at least BJ_WALKUP_SHARE of the frames reached.
 * @param {{ankX: number[], tMs: number[], takeIdx: number, startAnkX: number, dir: 1|-1, cmPerPx: number,
 *   fromMs?: number|null}} a ankX: the (smoothed) ankle x per frame (px); tMs: the frame times; takeIdx: the
 *   take-off frame; startAnkX: the ankle at take-off (px); dir: the direction of travel; fromMs: the end of the
 *   stand the guide saw (the athlete stood still 1.5 s there): the window runs from it to take-off, and walking
 *   into place before it is not judged. Without it, the BJ_WALKUP_WINDOW_MS before take-off.
 * @returns {{state: "none"|"unsure"|"foul", cm: number}}
 */
export function assessWalkUp({ ankX, tMs, takeIdx, startAnkX, dir, cmPerPx, fromMs = null }) {
  const t0 = tMs[takeIdx];
  const stand = typeof fromMs === "number" && Number.isFinite(fromMs) && fromMs < t0;
  /** @type {number[]} */
  const moved = [];
  for (
    let i = takeIdx - 1;
    i >= 0 && (stand ? tMs[i] >= /** @type {number} */ (fromMs) : t0 - tMs[i] <= BJ_WALKUP_WINDOW_MS);
    i--
  ) {
    const m = (startAnkX - ankX[i]) * dir * cmPerPx;
    if (Number.isFinite(m)) moved.push(m);
  }
  if (moved.length < BJ_WALKUP_MIN_FRAMES) return { state: "none", cm: 0 };
  const cm = pct(moved, 1 - BJ_WALKUP_SHARE);
  if (cm > BJ_WALKUP_REJECT_CM) return { state: "foul", cm };
  if (cm >= BJ_WALKUP_AMBER_CM) return { state: "unsure", cm };
  return { state: "none", cm: Math.max(0, cm) };
}

/**
 * The two feet are read for the landing spread only after the legs have settled: the BJ_LANDING_SETTLE_MS after
 * the landing frame, not from the landing frame itself (reject audit B3b). Own design, invented, tune from
 * calibration (docs/development/TUNABLES.md).
 */
export const BJ_LANDING_SETTLE_MS = 300;

/**
 * The landing spread is the median over this many frames from the end of the settle (the old window length).
 * Invented, tune from calibration.
 */
export const BJ_LANDING_SPREAD_FRAMES = 12;

/**
 * Fewer frames than this after the settle (the clip ends) and the landing spread is not read at all. Invented,
 * tune from calibration.
 */
export const BJ_LANDING_SPREAD_MIN_FRAMES = 3;

/**
 * A settled landing with the ankles further apart than this (cm) is amber BJ_LANDING_SPREAD_UNSURE, not a foul.
 * The old limit, kept; invented, tune from calibration.
 */
export const BJ_LANDING_SPREAD_LIMIT_CM = 28;

/**
 * The ankle spread at landing, after the settle.
 * @param {{spreadPx: number[], tMs: number[], landIdx: number, cmPerPx: number}} a spreadPx: the (smoothed)
 *   ankle spread per frame
 * @returns {{cm: number}|null} the median spread of the BJ_LANDING_SPREAD_FRAMES frames from the end of the
 *   settle; null when fewer than BJ_LANDING_SPREAD_MIN_FRAMES frames exist after it (not read)
 */
export function landingSpread({ spreadPx, tMs, landIdx, cmPerPx }) {
  let from = landIdx;
  while (from < spreadPx.length && tMs[from] - tMs[landIdx] < BJ_LANDING_SETTLE_MS) from++;
  const v = spreadPx.slice(from, from + BJ_LANDING_SPREAD_FRAMES).filter(x => Number.isFinite(x));
  if (v.length < BJ_LANDING_SPREAD_MIN_FRAMES) return null;
  return { cm: /** @type {number} */ (medianOf(v)) * cmPerPx };
}

// ---- Added after the virtual tests of 27 Dec 2026
// ---------------------------------------------------------------------------------------
/** The feet nearer to the edge of the picture than this share of its width: the landing may be outside. Own design. */
export const BJ_EDGE_SHARE = 0.03;

/**
 * The athlete lost for longer than this (ms) right after the move, or still moving at the last frame, on the
 * outer part of the picture (BJ_EDGE_ZONE): they jumped out of it. Own design.
 */
export const BJ_LOST_MS = 300;

export const BJ_EDGE_ZONE = 0.2;

/**
 * Did the jump leave the picture? Then the last place the feet were seen is not the landing (a 240 cm jump read
 * 71 cm too short, green).
 * @param {{footX: number[], tMs: number[], landIdx: number, dir: 1|-1, frameW: number, moving: boolean}} a
 *   footX: the foremost foot per frame (px); moving: still at jump speed at landIdx
 * @returns {boolean}
 */
export function leftPicture({ footX, tMs, landIdx, dir, frameW, moving }) {
  if (!(frameW > 0)) return false;
  const room = (/** @type {number} */ x) => (dir > 0 ? frameW - x : x) / frameW;
  const after = footX.slice(landIdx, landIdx + 12).filter(Number.isFinite);
  if (after.length && Math.min(...after.map(room)) < BJ_EDGE_SHARE) return true;
  const lost = landIdx >= tMs.length - 2 || tMs[landIdx + 1] - tMs[landIdx] > BJ_LOST_MS;
  return (lost || moving) && room(footX[landIdx]) < BJ_EDGE_ZONE;
}

/**
 * The lower foot this far (cm) above where it stands is in the air: the vertical lift the two-foot check
 * already asks for.
 */
export const BJ_AIR_CM = 2.2;

/**
 * The part of the flight that shows how the athlete took off; in the rest the legs reach for the landing. Own
 * design.
 */
export const BJ_EARLY_FLIGHT = 0.6;

/**
 * The flight inside the fast move, and how far the feet moved on the floor before it. In a run-up the fast move
 * starts with steps, one foot always down; in a jump both feet stay where they are until they leave.
 * @param {{footY: number[], ankX: number[], spreadPx: number[], takeIdx: number, landIdx: number, dir: 1|-1,
 *   cmPerPx: number, floorY: number}} a footY: the row of the lower foot (px, down is +)
 * @returns {{runCm: number, spreadCm: number|null, earlyCm: number}} runCm: along the floor before the flight;
 *   spreadCm: the feet apart in the flight, a median (null: no flight of 3 frames); earlyCm: the widest (90 %) in
 *   the first part of it, BJ_EARLY_FLIGHT: near the landing the legs may open
 */
export function flightOf({ footY, ankX, spreadPx, takeIdx, landIdx, dir, cmPerPx, floorY }) {
  let a = -1;
  let b = -1;
  for (let i = takeIdx; i <= landIdx; i++) {
    if ((floorY - footY[i]) * cmPerPx <= BJ_AIR_CM) continue;
    let j = i;
    while (j + 1 <= landIdx && (floorY - footY[j + 1]) * cmPerPx > BJ_AIR_CM) j++;
    if (j - i > b - a || a < 0) {
      a = i;
      b = j;
    }
    i = j;
  }
  if (a < 0) return { runCm: 0, spreadCm: null, earlyCm: 0 };
  const n = b - a + 1;
  return {
    runCm: Math.max(0, (ankX[Math.max(takeIdx, a - 1)] - ankX[takeIdx]) * dir * cmPerPx),
    spreadCm: n >= 3 ? /** @type {number} */ (medianOf(spreadPx.slice(a, b + 1))) * cmPerPx : null,
    earlyCm: n >= 3 ? pct(spreadPx.slice(a, a + Math.ceil(n * BJ_EARLY_FLIGHT)), 0.9) * cmPerPx : 0,
  };
}

/**
 * The feet this far apart (cm) for a moment in the flight is amber, for half of it a one-foot take-off: the
 * limit the two-foot check already used.
 */
export const BJ_FLIGHT_SPREAD_CM = 38;

/**
 * Falling back later than BJ_STEPBACK_WINDOW_MS, up to this long after the landing (ms), cannot be told from
 * walking back: amber, not a foul. Own design.
 */
export const BJ_LATE_BACK_MS = 3000;

/**
 * A walk back goes on; a fall back ends and the athlete stands there. The feet moving less than this (cm) in
 * the last BJ_LATE_STILL_MS of the time looked at is standing. Own design.
 */
export const BJ_LATE_STILL_CM = 4;

export const BJ_LATE_STILL_MS = 250;

/**
 * @param {{ankX: number[], tMs: number[], landIdx: number, dir: 1|-1, cmPerPx: number}} a
 * @returns {number} how far back the feet went in that time (cm; 0 when they did not, or are still walking)
 */
export function lateStepBack({ ankX, tMs, landIdx, dir, cmPerPx }) {
  const x0 = landingPlace(ankX, tMs, landIdx);
  const t0 = tMs[landIdx];
  const v = /** @type {number[]} */ ([]);
  const at = /** @type {number[]} */ ([]);
  for (let i = landIdx; i < ankX.length && tMs[i] - t0 <= BJ_LATE_BACK_MS; i++)
    if (tMs[i] - t0 > BJ_STEPBACK_WINDOW_MS) {
      v.push((x0 - ankX[i]) * dir * cmPerPx);
      at.push(tMs[i]);
    }
  const end = v.filter((_, k) => at[at.length - 1] - at[k] <= BJ_LATE_STILL_MS);
  const still = end.length > 1 && Math.max(...end) - Math.min(...end) <= BJ_LATE_STILL_CM;
  return !still || v.length < BJ_STEPBACK_MIN_FRAMES / 2 ? 0 : Math.max(0, pct(v, 0.9));
}
