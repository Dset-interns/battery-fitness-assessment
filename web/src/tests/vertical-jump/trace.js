// The numbers behind a vertical jump result, kept with the attempt so a rejection can be traced (debug read-out,
// numbers only). It repeats the first steps of the scoring in the old page (the scale, the running floor, the
// airborne frames) WITHOUT changing them: the scoring functions are frozen against the measurement-freeze tag, so
// this is a separate, read-only function.
import { median, medianFilter, pct } from "../../shared/numeric.js";

/**
 * @param {Array<{postureOk?: boolean, footY?: number, shToFootPx?: number}>} frames the recorded frames
 * @param {{cmPerPx?: number}|null|undefined} calib the scale the scoring used
 * @param {number} refHeightCm the height the body-size scale falls back to
 * @returns {{frames: number, usable: number, scale: string, refHeightCm: number, cmPerPx?: number,
 *   liftNeededCm?: number, maxLiftCm?: number, airRuns?: number, longestAirRunFrames?: number}}
 */
export function jumpTrace(frames, calib, refHeightCm) {
  const ok = frames.filter(f => f.postureOk && Number.isFinite(f.footY) && Number.isFinite(f.shToFootPx));
  const out = {
    frames: frames.length,
    usable: ok.length,
    scale: calib && calib.cmPerPx ? "tapped" : "body",
    refHeightCm: Math.round(refHeightCm),
  };
  if (ok.length < 8) return out;
  const foot = medianFilter(
    ok.map(f => /** @type {number} */ (f.footY)),
    3,
  );
  const shFoot = median(ok.map(f => /** @type {number} */ (f.shToFootPx)));
  const cmPerPx = calib && calib.cmPerPx ? calib.cmPerPx : (refHeightCm * 0.78) / shFoot;
  // as in the scoring: at least 3.2 cm above the running floor
  const liftThrPx = Math.max(3.2 / cmPerPx, 0.026 * shFoot);
  let run = 0;
  let longest = 0;
  let runs = 0;
  let maxLift = 0;
  for (let i = 0; i < foot.length; i++) {
    const floor = pct(foot.slice(Math.max(0, i - 20), Math.min(foot.length, i + 21)), 0.75);
    const lift = floor - foot[i];
    if (lift > maxLift) maxLift = lift;
    if (lift > liftThrPx) {
      run++;
      if (run === 1) runs++;
      if (run > longest) longest = run;
    } else run = 0;
  }
  const r1 = (/** @type {number} */ x) => Math.round(x * 10) / 10;
  return {
    ...out,
    cmPerPx: Math.round(cmPerPx * 1000) / 1000,
    liftNeededCm: r1(liftThrPx * cmPerPx),
    maxLiftCm: r1(maxLift * cmPerPx),
    airRuns: runs,
    longestAirRunFrames: longest,
  };
}
