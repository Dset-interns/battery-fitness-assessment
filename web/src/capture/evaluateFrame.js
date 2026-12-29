// @ts-nocheck
// Which person is the athlete, and what this test says about one frame.
import { t } from "../shared/i18n.js";
import { evalBroadJump } from "../tests/broad-jump/evaluate.js";
import { evalHeight } from "../tests/height/evaluate.js";
import { evalSitReach } from "../tests/sit-reach/evaluate.js";
import { evalSitUps } from "../tests/sit-ups/measure.js";
import { jumpFrame } from "../tests/vertical-jump/frame.js";

// Sit-ups: the pending "ready" and "go" cues and the stop, cleared when the camera stops
// which model and delegate the pose AI really runs on (full/lite, GPU/CPU): the device tier comes from it
// average ms of the parts of one frame (numbers for the attempt record)
export const segMs = { eval: null, draw: null, show: null, gray: null, calib: null };

export function seg(k, t0) {
  const ms = performance.now() - t0;
  segMs[k] = segMs[k] === null ? ms : 0.9 * segMs[k] + 0.1 * ms;
}

export function evaluateLiveFrame(testKey, lm, mask, W, H, calib, athlete) {
  if (testKey === "height") return evalHeight(lm, mask, W, H, calib);
  if (testKey === "sit_and_reach") return evalSitReach(lm, mask, W, H, calib, athlete);
  if (testKey === "vertical_jump") return jumpFrame(lm, W, H, t);
  if (testKey === "broad_jump") return evalBroadJump(lm, mask, W, H, calib, athlete);
  if (testKey === "sit_ups") return evalSitUps(lm, mask, W, H);
  return { postureOk: true, liveMetric: "Ready", reason: "" };
}

// ========================================================================= Attempt Scoring Engine (30-Frame
// Trimmed Median + Rule Audit)
// ========================================================================= Sit & Reach: the farthest reach HELD
// steadily for the handbook's 2 seconds. t: frame times (ms), v: reach values (cm), use: whether each frame may
// count (reaching, knees flat). A hold is an unbroken run of usable frames (no gap over 400 ms) lasting at least
// holdMs whose 10th-90th percentile range is within tolCm, so one jittery frame at 10-20 fps does not break it.
// Returns the hold with the highest median, or null. Scoring the best hold (not a percentile of every reaching
// frame) means the result does not depend on how long the recording ran or how much time was spent moving into
// position. Handbook Test 3 lets a tester or assistant hold the knees; Test 9 has a partner hold the feet. So two
// people are in the picture by design, and the athlete must be told apart from the helper. The athlete's legs lie
// along the floor (hip-to-ankle line close to horizontal); a kneeling or standing helper's legs do not. Pure
// function, so it can be tested.
export function pickAthlete(people, W, H, testKey) {
  if (!people || people.length < 2 || (testKey !== "sit_ups" && testKey !== "sit_and_reach")) return 0;
  let best = 0;
  let bestScore = Infinity;
  people.forEach((lm, i) => {
    let slope = Infinity;
    let hipY = 0;
    for (const [h, a] of [
      [23, 27],
      [24, 28],
    ]) {
      const ph = lm[h];
      const pa = lm[a];
      if (!ph || !pa || (ph.visibility ?? 0) < 0.3 || (pa.visibility ?? 0) < 0.3) continue;
      const dx = Math.abs(pa.x - ph.x) * W;
      const dy = Math.abs(pa.y - ph.y) * H;
      const deg = (Math.atan2(dy, dx + 1e-6) * 180) / Math.PI;
      if (deg < slope) {
        slope = deg;
        hipY = ph.y;
      }
    }
    const score = slope - 5 * hipY; // lower slope wins; on a tie the lower person in the picture wins
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}
