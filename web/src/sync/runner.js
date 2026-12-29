// One sync run: what the phone sends to the server, in what order, and what it does with every answer. The page
// starts a run when the phone comes back online, on a timer, after a result is saved and when the assessor presses
// "Sync now"; this file decides the rest. It is built from the pieces that already had their own rules and tests:
// the queue (queue.js), the backoff (backoff.js) and the resumable uploader (uploader.js). Everything that touches
// the world (the network, the stored files, the page's state) is handed in, so every rule here is tested with a
// fake server and, in tests/sync/runner_backend.test.js, against the real one.
//
// Order, and why:
// 1. Withdrawals. An athlete who withdrew consent must not wait behind a video.
// 2. The signing key, then the results. The server checks each attempt's signed declaration with the key it holds
// at that moment, so the key goes first. Only athletes
// whose record changed since the server last received it are sent (a fingerprint, src/sync/fingerprint.js), 50 to
// a request.
// 3. Videos and the weight photo, one by one, each resumable. A video is deleted from the phone only on the
// server's confirmation of the same hash and size, and only if
// the assessor chose that (queue.js canDeleteLocal). A run stops at once when the page says so (the camera screen
// opened: the upload must not compete with the live analysis) and never throws: every failure is an outcome.
import { summary } from "./queue.js";
import { newRun } from "./run.js";
import { sendFiles } from "./sendFiles.js";
import { sendResults } from "./sendResults.js";
import { sendWithdrawals } from "./sendWithdrawals.js";

/** @typedef {import("./queue.js").Item} Item */
/** @typedef {import("./uploader.js").FetchFn} FetchFn */

/**
 * Athletes per request. The server takes up to 500; 50 keeps one request small on a slow link. The number the
 * page always used.
 */
export const RESULTS_BATCH = 50;

/** @typedef {string|number} AthleteId */

/**
 * @typedef {object} SyncDeps
 * @property {string} base the server address, no trailing slash
 * @property {Record<string, string>} headers includes X-API-Key
 * @property {string} deviceId
 * @property {FetchFn} fetchFn
 * @property {() => number} now
 * @property {() => number} random
 * @property {() => boolean} online
 * @property {() => boolean} shouldStop true when the run must end now (checked between steps)
 * @property {() => Item[]} getQueue
 * @property {(queue: Item[]) => void} setQueue keeps the queue (the page saves its state)
 * @property {() => Promise<{ok: boolean, retry?: boolean, auth?: boolean, code?: string}>} registerKey puts the
 *   phone's signing key on the server; ok:false with retry:true means "no connection, try again", with auth:true
 *   "the server refused the key"
 * @property {() => Array<{id: AthleteId, fp: string}>} changedAthletes the athletes whose record differs from
 *   what the server last received, with their fingerprints
 * @property {(ids: AthleteId[]) => Promise<object>} buildBatch the body of one POST /v1/sync for these athletes
 * @property {(sent: {ids: AthleteId[], fps: Record<string, string>, refusedFps?: Record<string, string>, uids:
 *   Record<string, string>, accepted: number, attempts: number, rejected: Array<{local_id: string, reason:
 *   string}>}) => void} onBatchSent
 * @property {() => Array<{kind: "video"|"photo", athleteId: AthleteId, testKey: string, attemptNo: number, key:
 *   string, sha256?: string, bytes?: number, signed: boolean}>} mediaCandidates
 * @property {(athleteId: AthleteId) => string|undefined} uidOf the server's id for an athlete, once the athlete
 *   was sent
 * @property {(item: Item) => Promise<{blob: Blob, mime: string}|null>} loadBlob the stored file, or null when
 *   it is not on the phone
 * @property {(item: Item, o: {serverCopy: {sha256: string, bytes: number}, mayDeleteLocal: boolean}) =>
 *   Promise<boolean>} onUploaded mark it uploaded; mayDeleteLocal says the server confirmed the same hash and
 *   size, so the phone's copy MAY be freed (whether it is, is the assessor's setting); answers whether it was
 * @property {(e: {code: string} & Record<string, unknown>) => void} log
 * @property {(job: Parameters<typeof import("./uploader.js").uploadFile>[0]) => ReturnType<typeof
 * import("./uploader.js").uploadFile>} [upload] the uploader;
 *   uploadFile unless a test gives another
 */

/**
 * @typedef {object} SyncResult
 * @property {"offline"|"stopped"|"auth"|"done"|"partial"} outcome done: nothing left; partial: something is
 *   waiting or failed; auth: the server refused the key
 * @property {number} athletes accepted by the server in this run
 * @property {number} attempts attempts the server stored in this run
 * @property {Array<{local_id: string, reason: string}>} rejected
 * @property {number} uploaded files the server confirmed in this run
 * @property {number} deletedLocal of those, local copies freed (only when the assessor chose that and the
 *   server's confirmation matched)
 * @property {number} withdrawn athletes erased on the server in this run
 * @property {string[]} problems short English texts for the log and the status line
 * @property {{total: number, pending: number, waiting: number, done: number, failed: number}} queue
 */

/** @param {SyncResult["queue"]} queue @returns {SyncResult} */
const nothingYet = queue => ({
  outcome: "done",
  athletes: 0,
  attempts: 0,
  rejected: [],
  uploaded: 0,
  deletedLocal: 0,
  withdrawn: 0,
  problems: [],
  queue,
});

/**
 * @param {SyncDeps} d
 * @returns {Promise<SyncResult>}
 */
export async function runSync(d) {
  const res = nothingYet(summary(d.getQueue()));
  if (!d.online()) return { ...res, outcome: "offline" };
  const run = newRun(d, res);
  for (const step of [sendWithdrawals, sendResults, sendFiles]) {
    const ended = await step(run);
    if (ended) return run.finish(ended);
    if (d.shouldStop()) return run.finish("stopped");
  }
  const left = summary(run.queue());
  return run.finish(left.waiting || left.failed || left.pending ? "partial" : "done");
}

/**
 * The seconds a waiting item has left, for the status line.
 * @param {Item[]} queue
 * @param {number} now
 * @returns {number|null}
 */
export function nextTryInMs(queue, now) {
  const waits = queue
    .filter(i => i.state === "waiting" && typeof i.notBefore === "number")
    .map(i => /** @type {number} */ (i.notBefore) - now);
  return waits.length ? Math.max(0, Math.min(...waits)) : null;
}
