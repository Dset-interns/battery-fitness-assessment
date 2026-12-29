// Which files of one athlete go to the server, as queue items, and how a confirmed upload is written back. Pure:
// it reads the results and says what to send.
//
// The upload set is the one of ruling C42 (src/sync/uploadPlan.js): the video of the attempt that counted for each
// camera test, and the one weight photo. Not every attempt's video. A video is queued only if its declaration was
// signed (queue.js refuses the rest), and it carries the SHA-256 that the signed declaration names: the server
// compares the file it receives with that hash, and the phone may delete its copy only when the server confirms
// the same hash and size.
import { planUpload } from "./uploadPlan.js";

/**
 * @typedef {object} VideoRecord
 * @property {string} key
 * @property {number} [sizeBytes]
 * @property {boolean} [uploaded]
 * @property {number} [uploadedAt]
 * @property {boolean} [localDeleted]  the server confirmed it and the assessor chose to free the phone's copy
 */
/**
 * @typedef {object} AttemptLike
 * @property {boolean} [valid]
 * @property {number|null} [value]
 * @property {VideoRecord|null} [video]
 * @property {{signed?: boolean, videoSha256?: string}|null} [declaration]
 */

/**
 * The items to put in the queue for one athlete.
 * @param {{athleteId: string|number, results: Record<string, {attemptsHistory?: AttemptLike[]} & AttemptLike>,
 *   permitted: (testKey: string) => number, weightPhoto?: {key: string, sizeBytes?: number, uploaded?:
 *   boolean}|null}} a results: by test key, as the app stores them; permitted: the attempts the rules in force
 *   allow for a test
 * @returns {Array<{kind: "video"|"photo", athleteId: string|number, testKey: string, attemptNo: number, key:
 *   string, sha256?: string, bytes?: number, signed: boolean}>}
 */
export function mediaItemsFor({ athleteId, results, permitted, weightPhoto }) {
  const photoPending = !!(weightPhoto && weightPhoto.key && weightPhoto.sizeBytes && !weightPhoto.uploaded);
  const plan = planUpload(results, { weightPhotoKey: photoPending && weightPhoto ? weightPhoto.key : null, permitted });
  /** @type {ReturnType<typeof mediaItemsFor>} */
  const out = [];
  for (const p of plan.items) {
    if (p.kind === "photo") {
      out.push({
        kind: "photo",
        athleteId,
        testKey: p.testKey,
        attemptNo: 0,
        key: p.key,
        ...(weightPhoto && weightPhoto.sizeBytes ? { bytes: weightPhoto.sizeBytes } : {}),
        signed: true,
      });
      continue;
    }
    const r = results[p.testKey];
    const hist = r && r.attemptsHistory && r.attemptsHistory.length ? r.attemptsHistory : [r];
    const at = hist[p.attemptNo - 1];
    if (!at || !at.video || at.video.uploaded) continue; // already confirmed by the server: nothing more to send
    const d = at.declaration;
    const hash = d && typeof d.videoSha256 === "string" && /^[0-9a-f]{64}$/.test(d.videoSha256) ? d.videoSha256 : null;
    out.push({
      kind: "video",
      athleteId,
      testKey: p.testKey,
      attemptNo: p.attemptNo,
      key: p.key,
      ...(hash ? { sha256: hash } : {}),
      ...(at.video.sizeBytes ? { bytes: at.video.sizeBytes } : {}),
      // a signed declaration whose hash is missing or malformed cannot be checked against the file, so it is
      // treated as unsigned
      signed: !!(d && d.signed === true && hash),
    });
  }
  return out;
}

/**
 * Write a confirmed upload back onto the stored result: the video or photo is marked uploaded (and its local
 * copy deleted when that was done).
 * @param {{results: Record<string, {attemptsHistory?: AttemptLike[], photo?: {key: string, uploaded?: boolean,
 *   uploadedAt?: number}|null} & AttemptLike>}} a `results` by test key
 * @param {{kind: string, testKey?: string, key?: string}} item
 * @param {{now: number, localDeleted?: boolean}} o
 * @returns {boolean} whether something was marked
 */
export function markUploaded({ results }, item, { now, localDeleted = false }) {
  const r = item.testKey ? results[item.testKey] : undefined;
  if (!r || !item.key) return false;
  if (item.kind === "photo") {
    if (!r.photo || r.photo.key !== item.key) return false;
    r.photo.uploaded = true;
    r.photo.uploadedAt = now;
    return true;
  }
  const hist = r.attemptsHistory && r.attemptsHistory.length ? r.attemptsHistory : [r];
  const at = hist.find(h => h && h.video && h.video.key === item.key);
  if (!at || !at.video) return false;
  at.video.uploaded = true;
  at.video.uploadedAt = now;
  if (localDeleted) at.video.localDeleted = true;
  return true;
}
