// Is there room to record? The video is saved BEFORE the result is shown and counted, so a recording that cannot
// be stored must not start, rather than produce a result with no evidence. The browser's storage estimate gives
// the room; each test's largest clip (from the size table in limits.js, with the 50 percent tolerance) is how much
// one attempt may need. Pure: the page passes in the estimate.
import { SIZE_TOLERANCE, VIDEO_MB } from "./limits.js";

/**
 * Room kept free beyond the clip itself, in bytes (the result record, the log, the next attempt's start). Own
 * design.
 */
export const RESERVE_BYTES = 50 * 1024 * 1024;

/** Warn when less than this many clips of the largest size would still fit. Own design. */
export const WARN_CLIPS = 3;

/**
 * The most one attempt of this test may take: the largest size in the table with its tolerance.
 * @param {string} testKey
 * @returns {number|null} bytes, or null for a test with no clip
 */
export function maxClipBytes(testKey) {
  const row = /** @type {Record<string, readonly number[]|undefined>} */ (VIDEO_MB)[testKey];
  return row ? Math.ceil(row[1] * (1 + SIZE_TOLERANCE) * 1048576) : null;
}

/**
 * @param {{usage?: number|null, quota?: number|null}|null|undefined} estimate navigator.storage.estimate(), or
 *   null when the phone gives none
 * @param {string} testKey
 * @returns {{state: "ok"|"low"|"full"|"unknown", freeBytes: number|null, needBytes: number|null}} full: one
 *   attempt cannot be stored, so the recording must not start; low: it can, but only a few more; unknown: no
 *   estimate (not counted as full)
 */
export function storageState(estimate, testKey) {
  const need = maxClipBytes(testKey);
  if (need === null) return { state: "ok", freeBytes: null, needBytes: null };
  const q = estimate && Number(estimate.quota);
  const u = estimate && Number(estimate.usage);
  if (!estimate || !Number.isFinite(q) || !Number.isFinite(u) || /** @type {number} */ (q) <= 0)
    return { state: "unknown", freeBytes: null, needBytes: need };
  const free = Math.max(0, /** @type {number} */ (q) - /** @type {number} */ (u));
  if (free < need + RESERVE_BYTES) return { state: "full", freeBytes: free, needBytes: need };
  if (free < need * WARN_CLIPS + RESERVE_BYTES) return { state: "low", freeBytes: free, needBytes: need };
  return { state: "ok", freeBytes: free, needBytes: need };
}
