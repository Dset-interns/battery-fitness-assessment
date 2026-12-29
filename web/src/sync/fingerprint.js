// A short fingerprint of what the phone would send for one athlete, to tell whether it has changed since the
// server last received it. FNV-1a over the text of the athlete's record and results. It is for change detection
// only: it is not a security hash and nothing is trusted to it (the server upserts, so sending an unchanged
// athlete again would be harmless; the fingerprint just keeps a sync of 500 athletes from resending all of them).
//
// Pure: no DOM, no clock.

/**
 * @param {string} text
 * @returns {string} 8 hexadecimal characters
 */
export function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/**
 * The fingerprint of one athlete: the record and every result stored for them. Fields that are only about the
 * phone (the stored video's upload mark, the time of its upload, whether its local copy was deleted) are left
 * out, so marking a video uploaded does not make the athlete look changed.
 * @param {unknown} athlete
 * @param {unknown[]} results the athlete's results, in a fixed order, `undefined` for a test not yet done
 * @returns {string}
 */
export function athleteFingerprint(athlete, results) {
  const skip = new Set(["uploaded", "uploadedAt", "localDeleted"]);
  return fnv1a(JSON.stringify([athlete, results], (k, v) => (skip.has(k) ? undefined : v)));
}
