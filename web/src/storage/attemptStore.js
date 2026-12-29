// Keeping a recording safe: the video is stored BEFORE the result is counted, one record per recording, and a
// recording survives the app being killed at any moment.
//
// The life of one recording, and what is on disk after each step (every step is one write, so a kill leaves one of
// these states):
// 1. begin a journal record "j:<key>" says a recording started (state: recording)
// 2. chunks every second the recorder's piece is written as "c:<key>:<n>" (a kill loses at most the last second)
// 3. finalize the whole video is written as <key>, read back and its size checked, (state: stored)
// the journal is updated, the pieces are deleted
// 4. commit the result is written into the app state, then the journal is deleted (state: committed, journal gone)
// A result is never counted unless step 3 succeeded: no video, no result. If storage is full the attempt is
// refused with a clear error and nothing half-written is left behind that the assessor would mistake for a result.
// After a kill, `recover` finds every journal and puts it right: pieces are joined into a video; a stored video
// with no counted result is reported as an unfinished recording (kept, not counted, a free retake); a journal that
// is fully done is removed. Running it twice, or being killed during it, does no harm.
//
// Pure apart from the store the caller passes in, so the tests can kill it at every step.

/**
 * A store of keyed records, as IndexedDB gives (put/get/delete/list by prefix). All promises. @typedef {object}
 * KeyValueStore
 * @property {(key: string, value: any) => Promise<void>} put
 * @property {(key: string) => Promise<any>} get
 * @property {(key: string) => Promise<void>} del
 * @property {(prefix: string) => Promise<string[]>} keys
 */

/** What was recorded and for whom: no name, only the local ids. @typedef {object} RecordMeta
 * @property {number|string} athleteId
 * @property {string} testKey
 * @property {number} attemptNo
 * @property {string} mime
 * @property {number} startedAt  ms since the epoch */

export class StorageError extends Error {
  /** @param {"STORE_FULL"|"STORE_FAILED"|"STORE_VERIFY"} code @param {string} message @param {unknown} [cause] */
  constructor(code, message, cause) {
    super(message);
    this.name = "StorageError";
    this.code = code;
    this.cause = cause;
  }
}

/** Is this error the browser saying there is no room? @param {unknown} e */
export function isQuotaError(e) {
  const x = /** @type {{name?: string, code?: number}|null} */ (e && typeof e === "object" ? e : null);
  return !!x && (x.name === "QuotaExceededError" || x.code === 22 || x.name === "NS_ERROR_DOM_QUOTA_REACHED");
}

const J = "j:";
const C = "c:";

/** @param {string} key */ export const journalKey = key => J + key;

/** The prefix of every piece of one recording. @param {string} key */ export const chunkPrefix = key => `${C}${key}:`;

/** @param {string} key @param {number} n */ export const chunkKey = (key, n) =>
  `${chunkPrefix(key)}${String(n).padStart(6, "0")}`;

/**
 * Wrap a failed write in a StorageError that says whether it was for lack of room.
 * @param {unknown} e
 * @param {string} what
 */
function fail(e, what) {
  return isQuotaError(e)
    ? new StorageError("STORE_FULL", `${what}: storage is full`, e)
    : new StorageError("STORE_FAILED", `${what}: ${e instanceof Error ? e.message : String(e)}`, e);
}

/**
 * Step 1.
 * @param {KeyValueStore} store @param {string} key @param {RecordMeta} meta
 */
export async function beginRecord(store, key, meta) {
  try {
    await store.put(journalKey(key), { key, ...meta, state: "recording", chunks: 0 });
  } catch (e) {
    throw fail(e, "begin");
  }
}

/**
 * Step 2. A failed piece is not fatal (the recorder still holds it in memory and step 3 writes the whole
 * video); it is reported to the caller to log.
 * @param {KeyValueStore} store @param {string} key @param {number} n @param {Blob} blob @param {RecordMeta}
 *   meta
 * @returns {Promise<{ok: true}|{ok: false, error: StorageError}>}
 */
export async function saveChunk(store, key, n, blob, meta) {
  try {
    await store.put(chunkKey(key, n), { blob, n, athleteId: meta.athleteId });
    await store.put(journalKey(key), { key, ...meta, state: "recording", chunks: n + 1 });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: fail(e, `chunk ${n}`) };
  }
}

/**
 * Step 3: store the whole video and check it. Throws StorageError, leaving the pieces and the journal as they
 * were (so recovery can still join the pieces) when anything goes wrong.
 * @param {KeyValueStore} store @param {string} key
 * @param {{blob: Blob, durationSec: number, decl: unknown}} video
 * @param {RecordMeta} meta
 * @param {() => number} [now]
 * @returns {Promise<{key: string, mime: string, durationSec: number, sizeBytes: number, savedAt: number}>} what
 *   the attempt keeps
 */
export async function finalizeRecord(store, key, video, meta, now = Date.now) {
  if (!video.blob || !(video.blob.size > 0)) throw new StorageError("STORE_FAILED", "finalize: the recording is empty");
  const rec = {
    blob: video.blob,
    mime: meta.mime,
    durationSec: video.durationSec,
    decl: video.decl,
    sizeBytes: video.blob.size,
    athleteId: meta.athleteId,
    testKey: meta.testKey,
    attemptNo: meta.attemptNo,
    savedAt: now(),
  };
  try {
    await store.put(key, rec);
  } catch (e) {
    throw fail(e, "finalize");
  }
  let back;
  try {
    back = await store.get(key);
  } catch (e) {
    throw fail(e, "verify");
  }
  if (!back || back.sizeBytes !== video.blob.size || !back.blob || back.blob.size !== video.blob.size)
    throw new StorageError("STORE_VERIFY", "finalize: the stored video is not the one that was recorded");
  try {
    await store.put(journalKey(key), {
      key,
      ...meta,
      state: "stored",
      chunks: 0,
      sizeBytes: rec.sizeBytes,
      durationSec: video.durationSec,
    });
    for (const k of await store.keys(chunkPrefix(key))) await store.del(k);
  } catch (e) {
    throw fail(e, "finalize bookkeeping");
  }
  return { key, mime: meta.mime, durationSec: video.durationSec, sizeBytes: rec.sizeBytes, savedAt: rec.savedAt };
}

/**
 * Step 4: count the result. `commit` writes the result into the app state (and saves it); only after it returns
 * is the journal removed. A kill between the two leaves "stored" with a counted result, which recovery
 * recognises (`hasResult`) and cleans up.
 * @param {KeyValueStore} store @param {string} key @param {() => void} commit
 */
export async function commitResult(store, key, commit) {
  commit();
  try {
    await store.del(journalKey(key));
  } catch (e) {
    throw fail(e, "commit");
  }
}

/**
 * @typedef {object} Recovered a recording that was never counted: its video is kept
 * @property {string} key
 * @property {number|string} athleteId
 * @property {string} testKey
 * @property {number} attemptNo
 * @property {string} mime
 * @property {number} sizeBytes
 * @property {number} durationSec
 * @property {"joined_pieces"|"stored_video"} from whether the video had to be joined from pieces after a kill
 *   during recording
 */

/**
 * After a restart: put every journal right. Idempotent.
 * @param {KeyValueStore} store
 * @param {(key: string, journal: any) => boolean} hasResult is a result with this video already counted in the
 *   app state?
 * @param {() => number} [now]
 * @returns {Promise<{recovered: Recovered[], cleaned: string[], empty: string[]}>}
 */
export async function recover(store, hasResult, now = Date.now) {
  /** @type {Recovered[]} */ const recovered = [];
  /** @type {string[]} */ const cleaned = [];
  const empty = [];
  for (const jk of await store.keys(J)) {
    const j = await store.get(jk);
    if (!j || !j.key) {
      await store.del(jk);
      continue;
    }
    const key = /** @type {string} */ (j.key);
    let final = await store.get(key);
    if (!final) {
      const pieces = (await store.keys(chunkPrefix(key))).sort();
      const blobs = [];
      for (const pk of pieces) {
        const p = await store.get(pk);
        if (p && p.blob && p.blob.size > 0) blobs.push(p.blob);
      }
      if (!blobs.length) {
        for (const pk of pieces) await store.del(pk);
        await store.del(jk);
        empty.push(key);
        continue;
      }
      const blob = new Blob(blobs, { type: j.mime });
      final = {
        blob,
        mime: j.mime,
        durationSec: j.durationSec ?? null,
        decl: null,
        sizeBytes: blob.size,
        athleteId: j.athleteId,
        testKey: j.testKey,
        attemptNo: j.attemptNo,
        savedAt: now(),
        recovered: true,
      };
      await store.put(key, final);
      await store.put(jk, { ...j, state: "stored", chunks: 0, sizeBytes: blob.size });
      for (const pk of pieces) await store.del(pk);
      recovered.push({
        key,
        athleteId: j.athleteId,
        testKey: j.testKey,
        attemptNo: j.attemptNo,
        mime: j.mime,
        sizeBytes: blob.size,
        durationSec: final.durationSec ?? 0,
        from: "joined_pieces",
      });
      continue;
    }
    if (hasResult(key, j)) {
      for (const pk of await store.keys(chunkPrefix(key))) await store.del(pk);
      await store.del(jk);
      cleaned.push(key);
      continue;
    }
    // the whole video was written; the kill came before the journal was updated
    if (j.state !== "stored") await store.put(jk, { ...j, state: "stored", chunks: 0, sizeBytes: final.sizeBytes });
    for (const pk of await store.keys(chunkPrefix(key))) await store.del(pk);
    recovered.push({
      key,
      athleteId: j.athleteId,
      testKey: j.testKey,
      attemptNo: j.attemptNo,
      mime: final.mime || j.mime,
      sizeBytes: final.sizeBytes,
      durationSec: final.durationSec ?? 0,
      from: "stored_video",
    });
  }
  // Pieces whose journal is gone (a piece saved after the whole video was written and the journal closed): nothing
  // refers to them.
  const live = new Set((await store.keys(J)).map(k => k.slice(J.length)));
  for (const pk of await store.keys(C)) {
    const key = pk.slice(C.length, pk.lastIndexOf(":"));
    if (!live.has(key)) await store.del(pk);
  }
  return { recovered, cleaned, empty };
}

/**
 * Once the page has turned a recovered recording into an (uncounted) attempt in the state, the journal can go.
 * @param {KeyValueStore} store @param {string} key
 */
export async function closeRecovered(store, key) {
  await store.del(journalKey(key));
}
