// A 30 m or shuttle run is timed from the frames the page saw. When the page or the camera freezes during the run,
// the finish can be missed: a browser run on 25 Dec 2026 saved 16.30 s for a true 4.45 s, because the first run of
// the pose model held the page for 6.6 s at the finish line. On a busy PC the pose, read on every frame near the
// finish, left up to 0.43 s between frames there and 5.12 s was saved for the same 4.45 s. Two answers: the pose
// model runs for the first time between takes (POSE_WARM_EVERY_MS), and a run with a freeze in it is amber and
// says so.
//
// Pure: no DOM, no clock.

/**
 * The longest time without a frame between the start and the finish, in ms; over it the result is amber and
 * says so. The same value as POSE_MAX_GAP_MS (src/tests/shared/runFinish.js), over which pose frames are too far
 * apart to time a crossing. TUNABLES.md: TIMING_MAX_STALL_MS.
 */
export const TIMING_MAX_STALL_MS = 250;

/**
 * Until the pose model has seen a person it is run once per this many ms while nothing is recorded, so that its
 * slow first run is over before a take. Own design. TUNABLES.md: POSE_WARM_EVERY_MS.
 */
export const POSE_WARM_EVERY_MS = 1000;

/**
 * The longest time between two frames that lies at least partly between the start and the finish, in ms.
 * @param {ReadonlyArray<{t: number}>} frames  in time order, t in ms
 * @param {number} startT
 * @param {number} finishT
 * @returns {number}
 */
export function longestStallMs(frames, startT, finishT) {
  let ms = 0;
  for (let i = 1; i < frames.length; i++)
    if (frames[i].t > startT && frames[i - 1].t < finishT) ms = Math.max(ms, frames[i].t - frames[i - 1].t);
  return ms;
}
