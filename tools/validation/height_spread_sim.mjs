#!/usr/bin/env node
// Height: how the app's "spread" statistic relates to the noise of the single frames. SYNTHETIC ONLY: independent
// Gaussian frame noise around
// 170 cm and a fixed seed; it reads no video, no photo and no result. It is a property of the statistic, not a
// measurement of the app, and it
// says nothing about accuracy against a tape (that needs the pilot data). Used for the spread proposal in
// docs/history/reviews/height/01-developer.md.
//
// The statistic is the one of computeAttemptResultCore (web/index.html, Height): the steadiest window of 55 % of the
// frames
// (spread of its 15th to 85th percentile), then the peak-to-peak of the central 60 % (20th to 80th percentile) of
// that window.
//
//   node tools/validation/height_spread_sim.mjs
import { pathToFileURL } from "node:url";
const TRIALS = 2000,
  SIGMAS = [0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0],
  FRAME_COUNTS = [30, 100],
  LIMITS = [3.5, 2.0, 1.0];

let seed = 12345;
/**
 * @returns {number} a uniform number in [0, 1) (a small linear congruential generator, so the output is the same
 *   on every run)
 */
const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
/** @returns {number} a standard normal number (Box-Muller) */
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());

/** @param {number[]} vals frame readings in order @returns {number} the spread the app would report */
export function spreadOf(vals) {
  let best = vals;
  const winLen = Math.max(6, Math.min(vals.length, Math.round(vals.length * 0.55)));
  if (vals.length > winLen) {
    let bestSpread = Infinity;
    for (let i = 0; i <= vals.length - winLen; i++) {
      const sub = vals.slice(i, i + winLen).sort((a, b) => a - b);
      const l0 = Math.floor(sub.length * 0.15),
        h0 = Math.max(Math.ceil(sub.length * 0.85), l0 + 1);
      const sp = sub[h0 - 1] - sub[l0];
      if (sp < bestSpread) {
        bestSpread = sp;
        best = vals.slice(i, i + winLen);
      }
    }
  }
  const s = [...best].sort((a, b) => a - b),
    lo = Math.floor(s.length * 0.2),
    hi = Math.max(Math.ceil(s.length * 0.8), lo + 1),
    core = s.slice(lo, hi);
  return core.length > 1 ? core[core.length - 1] - core[0] : 0;
}
/** @param {number[]} xs @param {number} p @returns {number} the p-quantile */
const quantile = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const n of FRAME_COUNTS) {
    console.log(`${n} frames, ${TRIALS} trials per row (synthetic independent Gaussian noise)`);
    for (const sigma of SIGMAS) {
      const sp = Array.from({ length: TRIALS }, () => spreadOf(Array.from({ length: n }, () => 170 + sigma * gauss())));
      const green = LIMITS.map(
        l => `at ${l.toFixed(1)}: ${((100 * sp.filter(x => x <= l).length) / sp.length).toFixed(0)}%`,
      ).join(", ");
      console.log(
        `  sigma ${sigma} cm: median spread ${quantile(sp, 0.5).toFixed(2)}, p90 ${quantile(sp, 0.9).toFixed(2)}; share of attempts under the limit ${green}`,
      );
    }
  }
}
