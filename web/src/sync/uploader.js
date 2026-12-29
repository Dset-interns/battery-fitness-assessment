// The phone's side of the resumable upload (backend/app/uploads.py): start (or find) the upload, send the bytes in
// order with byte ranges, resume from the server's offset after any break, ask for completion, and accept only the
// server's CONFIRMATION that it holds the same SHA-256 and size. The result is shaped for the queue (queue.js): {
// ok, status, retryAfter, error, confirmed } so backoff, parking and the delete-after-confirmation rule all work
// from it.
//
// Pure apart from the `fetchFn` it is given (fetch in the page, a fake server in tests) and the blob it reads
// piece by piece.

/**
 * @typedef {{ok: boolean, status: number, headers: {get: (n: string) => string|null}, json: () => Promise<any>,
 *   text: () => Promise<string>}} HttpResponse
 */
/**
 * @typedef {(url: string, init: {method: string, headers?: Record<string, string>, body?: any}) =>
 *   Promise<HttpResponse>} FetchFn
 */

/**
 * @typedef {object} UploadJob
 * @property {FetchFn} fetchFn
 * @property {string} base the server address, no trailing slash
 * @property {Record<string, string>} headers includes X-API-Key
 * @property {string} athleteUid the server's uid for the athlete (from the sync response)
 * @property {string} testKey
 * @property {"video"|"photo"} kind
 * @property {string} key the stored file's key on the phone
 * @property {string|null} attemptId required for a video
 * @property {string} mime
 * @property {{size: number, slice: (a: number, b: number) => {arrayBuffer: () => Promise<ArrayBuffer>}}} blob
 * @property {string} sha256 lower-case hex of the stored file (the same value the signed declaration carries)
 * @property {number} [chunkBytes]
 * @property {(sent: number, total: number) => void} [onProgress]
 * @property {() => boolean} [shouldStop] asked before every request: true ends the upload at once with
 *   `stopped` (not a failure; what the server already holds is kept and the next try resumes from it)
 */

/**
 * @typedef {{ok: boolean, status: number|null, retryAfter?: string|null, error?: string, confirmed?: boolean,
 *   stopped?: boolean, serverCopy?: {sha256: string, bytes: number}}} UploadOutcome
 */

const MAX_RESUMES = 5;

/** @param {HttpResponse} r */
async function problem(r) {
  try {
    return (await r.text()).slice(0, 200);
  } catch {
    return "";
  }
}

/**
 * Upload one file. Never throws: every failure is an outcome the queue understands (status null means no connection).
 * @param {UploadJob} j
 * @returns {Promise<UploadOutcome>}
 */
export async function uploadFile(j) {
  const json = { ...j.headers, "content-type": "application/json" };
  const total = j.blob.size;
  const stop = () => !!(j.shouldStop && j.shouldStop());
  try {
    if (stop()) return { ok: false, status: null, stopped: true };
    const start = await j.fetchFn(`${j.base}/v1/uploads`, {
      method: "POST",
      headers: json,
      body: JSON.stringify({
        athlete_uid: j.athleteUid,
        test_key: j.testKey,
        kind: j.kind,
        key: j.key,
        attempt_id: j.attemptId,
        mime: j.mime,
        size_bytes: total,
        sha256: j.sha256,
      }),
    });
    if (start.status === 409) {
      const t = await problem(start);
      if (/ALREADY_STORED/.test(t))
        // the server already holds this exact file
        return { ok: true, status: 200, confirmed: true, serverCopy: { sha256: j.sha256, bytes: total } };
    }
    if (!start.ok)
      return {
        ok: false,
        status: start.status,
        retryAfter: start.headers.get("retry-after"),
        error: await problem(start),
      };
    let st = await start.json();
    let offset = st.offset;
    const step = Math.max(1, j.chunkBytes ?? st.chunk_bytes ?? 1048576);
    for (let resumes = 0; offset < total;) {
      if (stop()) return { ok: false, status: null, stopped: true };
      const last = Math.min(total, offset + step) - 1;
      const body = new Uint8Array(await j.blob.slice(offset, last + 1).arrayBuffer());
      const r = await j.fetchFn(`${j.base}/v1/uploads/${st.upload_id}`, {
        method: "PUT",
        headers: {
          ...j.headers,
          "content-range": `bytes ${offset}-${last}/${total}`,
          "content-type": "application/octet-stream",
        },
        body,
      });
      if (r.status === 409) {
        // the server is at another offset: carry on from there (a bounded number of times)
        const at = Number(r.headers.get("upload-offset"));
        if (!Number.isInteger(at) || at < 0 || at > total || ++resumes > MAX_RESUMES)
          return { ok: false, status: 409, error: "the upload offset could not be agreed" };
        offset = at;
        continue;
      }
      if (!r.ok)
        return { ok: false, status: r.status, retryAfter: r.headers.get("retry-after"), error: await problem(r) };
      st = await r.json();
      offset = st.offset;
      if (j.onProgress) j.onProgress(offset, total);
    }
    const done = await j.fetchFn(`${j.base}/v1/uploads/${st.upload_id}/complete`, {
      method: "POST",
      headers: j.headers,
    });
    if (!done.ok)
      return {
        ok: false,
        status: done.status,
        retryAfter: done.headers.get("retry-after"),
        error: await problem(done),
      };
    const c = await done.json();
    // Only the server's own confirmation counts, and only if it names the bytes we sent.
    const confirmed = c && c.confirmed === true && c.sha256 === j.sha256 && c.size_bytes === total;
    return confirmed
      ? { ok: true, status: 200, confirmed: true, serverCopy: { sha256: c.sha256, bytes: c.size_bytes } }
      : { ok: false, status: 422, error: "the server's confirmation does not match the file that was sent" };
  } catch (e) {
    // no connection, or the connection dropped
    return { ok: false, status: null, error: e instanceof Error ? e.message : String(e) };
  }
}
