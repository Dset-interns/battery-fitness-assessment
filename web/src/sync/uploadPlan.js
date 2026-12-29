// Which files go to the server for one athlete (ruling C42): one video for each of the nine camera tests, and one
// photo (the weight display). Not every attempt's video: the video of the attempt that counted. There is no
// override option, so a typed value never replaces a video. Pure: it reads the results and says what to send; it
// opens nothing.
import { bestOfPermitted } from "../scoring/attempts.js";
import { historyForServer } from "../scoring/newSession.js";

/** The nine tests that are recorded on camera (weight is a typed value with an optional photo). */
export const CAMERA_TESTS = Object.freeze([
  "height",
  "sit_and_reach",
  "vertical_jump",
  "broad_jump",
  "medicine_ball_throw",
  "sprint_30m",
  "shuttle_run",
  "sit_ups",
  "endurance_run",
]);

/** C42: at most this many videos and photos per athlete. */
export const MAX_VIDEOS = 9;

export const MAX_PHOTOS = 1;

/**
 * @typedef {object} AttemptRecord
 * @property {boolean} [valid]
 * @property {number|null} [value]
 * @property {{key: string, sizeBytes?: number}|null} [video]  the stored clip of this attempt, when there is one
 */
/**
 * @typedef {object} PlanItem
 * @property {"video"|"photo"} kind
 * @property {string} testKey
 * @property {number} attemptNo  1-based; 0 for the photo
 * @property {string} key  the key of the stored file
 * @property {number} [sizeBytes]
 */

/**
 * The upload set of one athlete. For each camera test: the video of the best valid attempt; when no attempt is
 * valid there is no result to evidence, so no video is sent (a rejected attempt's clip stays on the phone). If
 * the best attempt has no stored clip (storage was full), the test is listed in `missing` so the assessor can
 * be told; nothing is substituted.
 * @param {Record<string, {attemptsHistory?: AttemptRecord[]} & AttemptRecord>} results by test key, as the app
 *   stores them
 * @param {{weightPhotoKey?: string|null, permitted: (testKey: string) => number}} extra `permitted` is
 *   REQUIRED: the attempts the rules in force allow per test (the best is taken among the first N attempts that
 *   count). Without it the plan cannot tell which attempt counts, so it throws (fail closed)
 * @returns {{items: PlanItem[], missing: Array<{testKey: string, reason:
 *   "no_valid_attempt"|"no_stored_video"}>}}
 */
export function planUpload(results, extra) {
  if (!extra || typeof extra.permitted !== "function")
    throw new Error(
      "planUpload needs `permitted` (the attempts the rules in force allow per test): it cannot tell which attempt counts",
    );
  /** @type {PlanItem[]} */
  const items = [];
  const permittedOf = extra.permitted;
  /** @type {Array<{testKey: string, reason: "no_valid_attempt"|"no_stored_video"}>} */
  const missing = [];
  for (const testKey of CAMERA_TESTS) {
    const r = results[testKey];
    if (!r) continue;
    const hist = historyForServer(
      r.attemptsHistory && r.attemptsHistory.length ? r.attemptsHistory : [r],
      permittedOf(testKey),
    );
    const best = bestOfPermitted(testKey, hist, permittedOf(testKey));
    if (!best) {
      missing.push({ testKey, reason: "no_valid_attempt" });
      continue;
    }
    if (!best.video || !best.video.key) {
      missing.push({ testKey, reason: "no_stored_video" });
      continue;
    }
    items.push({
      kind: "video",
      testKey,
      attemptNo: hist.indexOf(best) + 1,
      key: best.video.key,
      ...(best.video.sizeBytes ? { sizeBytes: best.video.sizeBytes } : {}),
    });
  }
  if (extra.weightPhotoKey) items.push({ kind: "photo", testKey: "weight", attemptNo: 0, key: extra.weightPhotoKey });
  return { items, missing };
}
