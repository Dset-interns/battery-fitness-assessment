// Smoothing of the pose landmarks before anything reads them (Hemanth, 9 Dec: the vision model is MediaPipe and
// cannot be retrained before the 20th, so the signal is improved around it). Pure: no page, no state outside the
// object the caller keeps.
//
// The filter is the "One Euro" filter (Casiez, Roussel, Vogel, CHI 2012): a low cut-off when a landmark is nearly
// still, so jitter is removed, and a cut-off that rises with its speed, so a real movement is followed with little
// delay. Only tests where the body is held still are smoothed (see SMOOTHING). The timed and jumping tests are
// left raw: a smoothed landmark lags a little, and a late take-off, landing or finish line crossing is a wrong
// result, not a nicer picture. Which tests are listed is a first guess to tune from footage
// (docs/development/TUNABLES.md).
//
// HEIGHT ONLY (owner decision, 11 Dec 2026). Sit and Reach is NOT smoothed: it is judged by a foul (two bounces of
// at least BOUNCE_MIN_AMPLITUDE_CM, 3.0 cm), and a low-pass filter can hide a real bounce (a 2.5 Hz bounce of 4.5
// cm read as about 2.9 cm in the senior review of 10 Dec, under the 3.0 cm limit). Revisit with footage (KI-024).
// The downstream thresholds (HEIGHT_GREEN_SPREAD_CM, BOUNCE_MIN_AMPLITUDE_CM) were set on RAW landmarks
// (docs/development/TUNABLES.md, Landmark smoothing).

/** @typedef {{x: number, y: number, z?: number, visibility?: number}} Landmark */
/** @typedef {{minCutoffHz: number, beta: number}} SmoothingParams */

/**
 * Per test: the cut-off at rest (Hz) and how fast it rises with speed. Landmarks are fractions of the frame, so
 * speed is in frame-widths per second.
 */
export const SMOOTHING = Object.freeze({
  height: Object.freeze({ minCutoffHz: 1.5, beta: 8 }),
});

/**
 * The switch: false turns the smoothing off for every test (all landmarks are read raw), for the 15 Dec
 * re-check or if the field shows it does harm. It is one named constant (no other code reads a test list);
 * `newSmoother(testKey, { enabled })` lets a test or a settings screen pass the choice in. Own design, owner
 * decision 11 Dec.
 */
export const LANDMARK_SMOOTHING_ENABLED = false;

/** The cut-off for the speed estimate itself (Hz), the One Euro paper's default. */
export const DERIVATIVE_CUTOFF_HZ = 1;

/** A gap longer than this (ms) starts the filter again: the landmarks of a minute ago say nothing about now. */
export const RESET_AFTER_GAP_MS = 500;

/**
 * A mid-hip jump larger than this in one frame (fraction of the frame) is a different person or a lost track,
 * so the filter starts again.
 */
export const RESET_AFTER_JUMP = 0.2;

const HIPS = [23, 24];

/**
 * @typedef {Object} SmootherState
 * @property {string} testKey
 * @property {SmoothingParams | null} params null: this test is not smoothed
 * @property {number | null} lastT
 * @property {{x: number, y: number, z: number, dx: number, dy: number, dz: number}[] | null} hat the smoothed
 *   value and speed of each landmark
 * @property {number} resets how many times the filter started again (for the log)
 */

/**
 * @param {string} testKey
 * @param {{enabled?: boolean}} [o]  enabled: the switch; LANDMARK_SMOOTHING_ENABLED unless given
 * @returns {SmootherState}
 */
export function newSmoother(testKey, { enabled = LANDMARK_SMOOTHING_ENABLED } = {}) {
  const params = enabled ? /** @type {Record<string, SmoothingParams>} */ (SMOOTHING)[testKey] || null : null;
  return { testKey, params, lastT: null, hat: null, resets: 0 };
}

/** @param {number} cutoffHz @param {number} dtSec */
function alpha(cutoffHz, dtSec) {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dtSec);
}

/** @param {Landmark[]} lm @returns {number} fraction of the frame, NaN when the hips are missing */
function midHipX(lm) {
  const a = lm[HIPS[0]];
  const b = lm[HIPS[1]];
  return a && b ? (a.x + b.x) / 2 : NaN;
}

/** @param {Landmark[]} lm @returns {number} */
function midHipY(lm) {
  const a = lm[HIPS[0]];
  const b = lm[HIPS[1]];
  return a && b ? (a.y + b.y) / 2 : NaN;
}

/**
 * The smoothed landmarks for one frame. The input is not changed. A test that is not smoothed gets its own
 * landmarks back.
 * @param {SmootherState} st the caller's state, updated here
 * @param {Landmark[]} lm the raw landmarks of the athlete
 * @param {number} tMs the time of the frame (ms), increasing
 * @returns {Landmark[]}
 */
export function smoothLandmarks(st, lm, tMs) {
  if (!st.params || !lm || !lm.length) return lm;
  const p = st.params;
  if (
    !lm.every(q => q && Number.isFinite(q.x) && Number.isFinite(q.y) && (q.z === undefined || Number.isFinite(q.z)))
  ) {
    st.hat = null;
    st.lastT = null;
    return lm;
  } // a NaN would poison the filter state until the next reset: pass this frame through and start again at the next
  const gap = st.lastT === null ? Infinity : tMs - st.lastT;
  let restart = !st.hat || st.hat.length !== lm.length || !(gap > 0) || gap > RESET_AFTER_GAP_MS;
  if (!restart && st.hat) {
    const prevHip = { x: (st.hat[HIPS[0]].x + st.hat[HIPS[1]].x) / 2, y: (st.hat[HIPS[0]].y + st.hat[HIPS[1]].y) / 2 };
    const jump = Math.hypot(midHipX(lm) - prevHip.x, midHipY(lm) - prevHip.y);
    if (jump > RESET_AFTER_JUMP) restart = true;
  }
  if (restart) {
    if (st.hat) st.resets++;
    st.hat = lm.map(q => ({ x: q.x, y: q.y, z: q.z ?? 0, dx: 0, dy: 0, dz: 0 }));
    st.lastT = tMs;
    return lm.map(q => ({ ...q }));
  }
  const hat = /** @type {NonNullable<SmootherState["hat"]>} */ (st.hat);
  const dt = gap / 1000;
  const aD = alpha(DERIVATIVE_CUTOFF_HZ, dt);
  const out = lm.map((q, i) => {
    const h = hat[i];
    /** @param {"x"|"y"|"z"} k @param {"dx"|"dy"|"dz"} dk @param {number} raw */
    const one = (k, dk, raw) => {
      const speed = (raw - h[k]) / dt;
      h[dk] = h[dk] + aD * (speed - h[dk]);
      const cutoff = p.minCutoffHz + p.beta * Math.abs(h[dk]);
      h[k] = h[k] + alpha(cutoff, dt) * (raw - h[k]);
      return h[k];
    };
    const x = one("x", "dx", q.x);
    const y = one("y", "dy", q.y);
    const z = one("z", "dz", q.z ?? 0);
    return q.z === undefined ? { ...q, x, y } : { ...q, x, y, z };
  });
  st.lastT = tMs;
  return out;
}
