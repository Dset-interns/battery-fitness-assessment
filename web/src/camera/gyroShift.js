// Hand shake taken out with the phone's own tilt sensor, for walls with nothing to follow (src/vision/bgShift.js
// says "not reliable" on a plain wall). Tilting the phone by an angle moves the whole picture up or down by about
// (focal length in px) x tan(angle). The sensor is accurate to about 0.1 degree, which is a pixel or two. What is
// NOT known, and differs by phone, is (1) how many pixels a degree is (the camera's field of view) and (2) how
// late the recording starts against the sensor clock. Both are LEARNED here from an attempt in which the
// background could be followed, and then used where it cannot. Until a fit is good, nothing changes. Only the
// up-down tilt (beta) is used: it is what moves the picture up and down. Sideways or up-down movement of the hand
// itself is not corrected.

/**
 * The recording starts this much later than the sensor log at most (ms), and the fit looks for the lag in steps
 * of LAG_STEP_MS.
 */
export const LAG_MAX_MS = 500;

export const LAG_STEP_MS = 20;

/**
 * A fit needs at least this many frames with a followed background, and a shake of at least this many px to fit
 * against (a still phone fits anything). Provisional.
 */
export const FIT_MIN_FRAMES = 15;

export const FIT_MIN_AMPLITUDE_PX = 4;

/** The correlation between the background's shift and the tilt, above which a fit is trusted. Provisional. */
export const FIT_MIN_R = 0.7;

/**
 * @typedef {{t: number, beta: number}} Tilt t: ms on the sensor clock (zero when the recording was started),
 *   beta: degrees
 */
/** @typedef {{lagMs: number, pxPerDeg: number, r: number, n: number, ampPx: number}} GyroFit */

/**
 * The tilt angle at a time, by linear interpolation of the log; null outside the log.
 * @param {Tilt[]} s sorted by t @param {number} t
 * @returns {number|null}
 */
export function betaAt(s, t) {
  if (s.length < 2 || t < s[0].t || t > s[s.length - 1].t) return null;
  let lo = 0;
  let hi = s.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (s[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = s[lo];
  const b = s[hi];
  const w = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
  return a.beta + (b.beta - a.beta) * w;
}

/**
 * Learn the lag and the pixels-per-degree from frames whose background shift was measured.
 * @param {Array<{t: number, bg: number|null}>} frames t: ms in the clip; bg: the background's vertical shift in
 *   px (null: not followed)
 * @param {Tilt[]} sensor
 * @returns {GyroFit|null} null when there is too little shake or too few followed frames to fit, or the fit is
 *   poor
 */
export function fitGyro(frames, sensor) {
  const f = frames.filter(x => x.bg !== null);
  if (f.length < FIT_MIN_FRAMES) return null;
  const bgs = f.map(x => /** @type {number} */ (x.bg)).sort((a, b) => a - b);
  const ampPx = bgs[Math.floor(0.95 * (bgs.length - 1))] - bgs[Math.floor(0.05 * (bgs.length - 1))];
  if (ampPx < FIT_MIN_AMPLITUDE_PX) return null;
  /** @type {GyroFit|null} */ let best = null;
  for (let lag = 0; lag <= LAG_MAX_MS; lag += LAG_STEP_MS) {
    const pairs = f
      .map(x => [betaAt(sensor, x.t + lag), /** @type {number} */ (x.bg)])
      .filter(/** @returns {p is [number, number]} */ p => p[0] !== null);
    if (pairs.length < FIT_MIN_FRAMES) continue;
    const mg = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
    const mb = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
    let sgg = 0;
    let sbb = 0;
    let sgb = 0;
    for (const [g, b] of pairs) {
      sgg += (g - mg) ** 2;
      sbb += (b - mb) ** 2;
      sgb += (g - mg) * (b - mb);
    }
    if (sgg < 1e-9 || sbb < 1e-9) continue;
    const r = sgb / Math.sqrt(sgg * sbb);
    if (!best || Math.abs(r) > best.r)
      best = { lagMs: lag, pxPerDeg: sgb / sgg, r: Math.abs(r), n: pairs.length, ampPx: Math.round(ampPx * 10) / 10 };
  }
  return best && best.r >= FIT_MIN_R ? best : null;
}

/**
 * The picture's vertical shift from the tilt log alone, at each frame time (up to a constant, which cancels
 * because every height in the attempt is shifted alike).
 * @param {number[]} times frame times in the clip (ms) @param {Tilt[]} sensor @param {GyroFit} fit
 * @returns {Array<number|null>} null where the log does not cover the frame
 */
export function gyroShifts(times, sensor, fit) {
  return times.map(t => {
    const b = betaAt(sensor, t + fit.lagMs);
    return b === null ? null : b * fit.pxPerDeg;
  });
}
