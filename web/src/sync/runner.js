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
import { sha256Blob } from "../integrity/sha256.js";
import { isDue } from "./backoff.js";
import { canDeleteLocal, enqueue, recordOutcome, reviveWithdrawals, summary } from "./queue.js";
import { uploadFile } from "./uploader.js";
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
 * @property {(job: Parameters<typeof uploadFile>[0]) => ReturnType<typeof uploadFile>} [upload] the uploader;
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

/**
 * @param {FetchFn} fetchFn @param {string} method @param {string} url @param {Record<string, string>} headers
 *   @param {string} [body]
 * @returns {Promise<{ok: boolean, status: number|null, retryAfter: string|null, json: () => Promise<any>,
 *   error?: string}>}
 */
async function call(fetchFn, method, url, headers, body) {
  try {
    const r = await fetchFn(url, { method, headers, ...(body !== undefined ? { body } : {}) });
    return {
      ok: r.ok,
      status: r.status,
      retryAfter: r.headers.get("retry-after"),
      json: () => r.json(),
      ...(r.ok ? {} : { error: (await r.text().catch(() => "")).slice(0, 200) }),
    };
  } catch (e) {
    return {
      ok: false,
      status: null,
      retryAfter: null,
      json: async () => ({}),
      error: e instanceof Error ? e.message : String(e),
    }; // no connection, or it dropped
  }
}

const isAuth = (/** @type {number|null} */ s) => s === 401 || s === 403;

/**
 * @param {SyncDeps} d
 * @returns {Promise<SyncResult>}
 */
export async function runSync(d) {
  /** @type {SyncResult} */
  const res = {
    outcome: "done",
    athletes: 0,
    attempts: 0,
    rejected: [],
    uploaded: 0,
    deletedLocal: 0,
    withdrawn: 0,
    problems: [],
    queue: { total: 0, pending: 0, waiting: 0, done: 0, failed: 0 },
  };
  if (!d.online()) return { ...res, outcome: "offline", queue: summary(d.getQueue()) };
  // The page may change its queue while a run is awake (an athlete is removed and a withdrawal is queued during an
  // upload). So the run never keeps its own copy: every read takes the page's current queue and every change is
  // applied to that current queue and handed back, by item id (senior review MAJOR-1).
  const cur = () => d.getQueue();
  /** @param {(q: Item[]) => Item[]} change */
  const keep = change => {
    d.setQueue(change(cur()));
  };
  const drop = (/** @type {string} */ id) => keep(q => q.filter(i => i.id !== id));
  /**
   * @param {string} id
   * @param {{ok: boolean, status: number|null, retryAfter?: string|null, error?: string, confirmed?: boolean,
   *   network?: boolean}} o
   */
  const record = (id, o) => keep(q => recordOutcome(q, id, o, d.now(), d.random));
  const jsonHeaders = { ...d.headers, "content-type": "application/json" };
  const dueOf = (/** @type {(i: Item) => boolean} */ pick) => cur().find(i => pick(i) && isDue(i, d.now()));
  const finish = (/** @type {SyncResult["outcome"]} */ outcome) => {
    res.outcome = outcome;
    res.queue = summary(cur());
    return res;
  };
  const authStop = (/** @type {string} */ what) => {
    res.problems.push(`The server refused the key (${what}).`);
    d.log({ code: "SYNC_AUTH_REFUSED", what });
    return finish("auth");
  };

  // ---- 1. withdrawals (never parked: one that an earlier version parked as failed is tried again)
  keep(reviveWithdrawals);
  for (let it = dueOf(i => i.kind === "withdrawal"); it && !d.shouldStop(); it = dueOf(i => i.kind === "withdrawal")) {
    const r = await call(
      d.fetchFn,
      "POST",
      `${d.base}/v1/athletes/${encodeURIComponent(String(it.key))}/withdraw`,
      jsonHeaders,
      JSON.stringify({ device_id: d.deviceId }),
    );
    const done = r.ok || r.status === 404; // erased now, or already gone: both are what was asked for
    record(it.id, { ok: done, status: r.status, retryAfter: r.retryAfter, ...(r.error ? { error: r.error } : {}) });
    if (done) {
      res.withdrawn++;
      drop(it.id);
      d.log({ code: "SYNC_WITHDRAWN", athleteId: it.athleteId });
    } else if (isAuth(r.status)) return authStop("withdrawal");
  }
  if (d.shouldStop()) return finish("stopped");

  // ---- 2. the signing key, then the results of the athletes that changed
  const changed = d.changedAthletes();
  if (changed.length && !cur().some(i => i.kind === "results"))
    keep(q => enqueue(q, [{ kind: "results", athleteId: "all" }]).queue);
  // nothing is left to send
  if (!changed.length && cur().some(i => i.kind === "results")) keep(q => q.filter(i => i.kind !== "results"));
  let keyOk = true;
  const resultsItem = dueOf(i => i.kind === "results");
  if (resultsItem && changed.length) {
    const reg = await d.registerKey();
    if (!reg.ok && reg.auth) {
      record(resultsItem.id, { ok: false, status: 401, error: "the server refused the key" });
      return authStop("signing key");
    }
    if (!reg.ok && reg.retry) {
      record(resultsItem.id, { ok: false, status: null, error: "could not register the signing key: no connection" });
      res.problems.push("No connection to the server.");
    } else {
      if (!reg.ok) {
        keyOk = false;
        res.problems.push(
          `The signing key could not be registered (${reg.code || "unknown"}): videos will not be sent.`,
        );
        d.log({ code: "SYNC_KEY_NOT_REGISTERED", reason: reg.code || "" });
      }
      let failure = null;
      for (let i = 0; i < changed.length && !d.shouldStop(); i += RESULTS_BATCH) {
        const chunk = changed.slice(i, i + RESULTS_BATCH);
        const r = await call(
          d.fetchFn,
          "POST",
          `${d.base}/v1/sync`,
          jsonHeaders,
          JSON.stringify(await d.buildBatch(chunk.map(c => c.id))),
        );
        if (!r.ok) {
          failure = r;
          break;
        }
        const out = await r.json();
        const uids = out && out.athlete_uids && typeof out.athlete_uids === "object" ? out.athlete_uids : {};
        const rejected = Array.isArray(out && out.rejected) ? out.rejected : [];
        /** @type {Record<string, string>} */ const fps = {};
        const refused = new Set(rejected.map((/** @type {{local_id: unknown}} */ x) => String(x && x.local_id)));
        /** @type {Record<string, string>} */ const refusedFps = {};
        for (const c of chunk) {
          if (!refused.has(String(c.id))) fps[String(c.id)] = c.fp;
          else refusedFps[String(c.id)] = c.fp;
        } // a rejected athlete is NOT marked as sent; its fingerprint is remembered (src/sync/refusals.js)
        d.onBatchSent({
          ids: chunk.map(c => c.id),
          fps,
          refusedFps,
          uids,
          accepted: Number(out && out.accepted_athletes) || 0,
          attempts: Number(out && out.attempts_upserted) || 0,
          rejected,
        });
        res.athletes += Number(out && out.accepted_athletes) || 0;
        res.attempts += Number(out && out.attempts_upserted) || 0;
        res.rejected.push(...rejected);
      }
      if (failure) {
        record(resultsItem.id, {
          ok: false,
          status: failure.status,
          retryAfter: failure.retryAfter,
          ...(failure.error ? { error: failure.error } : {}),
        });
        if (isAuth(failure.status)) return authStop("results");
        res.problems.push(
          failure.status === null
            ? "No connection to the server."
            : `The server answered ${failure.status} to the results.`,
        );
      } else if (!d.shouldStop()) drop(resultsItem.id);
    }
  }
  if (d.shouldStop()) return finish("stopped");

  // ---- 3. videos and the weight photo
  if (keyOk) {
    const candidates = d.mediaCandidates();
    const added = enqueue(cur(), candidates);
    if (added.added.length || added.refused.length) keep(q => enqueue(q, candidates).queue);
    for (const r of added.refused) d.log({ code: "SYNC_VIDEO_NOT_QUEUED", id: r.id, reason: r.reason });
    for (
      let it = dueOf(i => i.kind === "video" || i.kind === "photo");
      it && !d.shouldStop();
      it = dueOf(i => i.kind === "video" || i.kind === "photo")
    ) {
      const uid = d.uidOf(it.athleteId);
      // network: false, because this null status is not a lost connection: it counts as a failed try
      if (!uid) {
        record(it.id, { ok: false, status: null, network: false, error: "the athlete has not been sent yet" });
        continue;
      }
      const loaded = await d.loadBlob(it);
      if (!loaded) {
        record(it.id, { ok: false, status: 404, error: "the file is not stored on this phone" });
        res.problems.push(`A ${it.kind} is not stored on this phone, so it cannot be sent.`);
        continue;
      }
      if (it.kind === "video" && typeof it.bytes === "number" && loaded.blob.size !== it.bytes) {
        record(it.id, { ok: false, status: 422, error: "the stored file is not the size that was signed" });
        res.problems.push("A video on the phone is not the size that was signed, so it was not sent.");
        d.log({ code: "SYNC_FILE_SIZE_MISMATCH", id: it.id, stored: loaded.blob.size, signed: it.bytes });
        continue;
      }
      const o = await (d.upload || uploadFile)({
        fetchFn: d.fetchFn,
        base: d.base,
        headers: d.headers,
        athleteUid: uid,
        testKey: String(it.testKey),
        kind: /** @type {"video"|"photo"} */ (it.kind),
        key: String(it.key),
        attemptId: it.kind === "video" ? String(it.key) : null,
        mime: loaded.mime,
        blob: loaded.blob,
        sha256: it.sha256 || (await sha256Blob(loaded.blob)),
        shouldStop: d.shouldStop,
      });
      // told to stop in the middle of a file: not a failure, the item stays as it was and the next run resumes
      // from the server's offset
      if (o.stopped) return finish("stopped");
      record(it.id, o);
      const now = cur().find(i => i.id === it.id);
      if (now && now.state === "done" && o.serverCopy) {
        const deleted = await d.onUploaded(now, {
          serverCopy: o.serverCopy,
          mayDeleteLocal: canDeleteLocal(now, o.serverCopy),
        });
        drop(it.id);
        res.uploaded++;
        if (deleted) res.deletedLocal++;
      } else if (now && now.state === "done")
        drop(it.id); // confirmed with no copy to compare: nothing more can be said, the item is finished
      else if (isAuth(o.status)) return authStop("upload");
      else if (!o.ok && now && now.state === "failed") {
        res.problems.push(`A ${it.kind} could not be sent: ${o.error || o.status}.`);
        d.log({ code: "SYNC_UPLOAD_FAILED", id: it.id, status: o.status, error: String(o.error || "").slice(0, 120) });
      }
    }
  }
  if (d.shouldStop()) return finish("stopped");
  const left = summary(cur());
  res.queue = left;
  res.outcome = left.waiting || left.failed || left.pending ? "partial" : "done";
  return res;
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
