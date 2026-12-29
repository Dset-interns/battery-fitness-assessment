// Sync, step 3: the videos and the weight photo.
import { sha256Blob } from "../integrity/sha256.js";
import { canDeleteLocal, enqueue } from "./queue.js";
import { isAuth } from "./run.js";
import { uploadFile } from "./uploader.js";

/** @typedef {import("./run.js").Run} Run */
/** @typedef {import("./queue.js").Item} Item */

/** Puts the files that may be sent into the queue. @param {Run} run */
function queueFiles({ d, queue, keep }) {
  const files = d.mediaCandidates();
  const added = enqueue(queue(), files);
  if (added.added.length || added.refused.length) keep(q => enqueue(q, files).queue);
  for (const r of added.refused) d.log({ code: "SYNC_VIDEO_NOT_QUEUED", id: r.id, reason: r.reason });
}

/** The file as it was signed, or null when it cannot be sent. @param {Run} run @param {Item} it */
async function fileToSend({ d, res, record }, it) {
  const loaded = await d.loadBlob(it);
  if (!loaded) {
    record(it.id, { ok: false, status: 404, error: "the file is not stored on this phone" });
    res.problems.push(`A ${it.kind} is not stored on this phone, so it cannot be sent.`);
    return null;
  }
  if (it.kind === "video" && typeof it.bytes === "number" && loaded.blob.size !== it.bytes) {
    record(it.id, { ok: false, status: 422, error: "the stored file is not the size that was signed" });
    res.problems.push("A video on the phone is not the size that was signed, so it was not sent.");
    d.log({ code: "SYNC_FILE_SIZE_MISMATCH", id: it.id, stored: loaded.blob.size, signed: it.bytes });
    return null;
  }
  return loaded;
}

/** @param {Run} run @param {Item} it @param {string} uid @param {{blob: Blob, mime: string}} file */
async function upload({ d }, it, uid, file) {
  return (d.upload || uploadFile)({
    fetchFn: d.fetchFn,
    base: d.base,
    headers: d.headers,
    athleteUid: uid,
    testKey: String(it.testKey),
    kind: /** @type {"video"|"photo"} */ (it.kind),
    key: String(it.key),
    attemptId: it.kind === "video" ? String(it.key) : null,
    mime: file.mime,
    blob: file.blob,
    sha256: it.sha256 || (await sha256Blob(file.blob)),
    shouldStop: d.shouldStop,
  });
}

/**
 * The server has the file: the phone's copy may be freed when it is the same.
 * @param {Run} run
 * @param {Item} item
 * @param {any} serverCopy
 */
async function uploaded({ d, res, drop }, item, serverCopy) {
  const mayDeleteLocal = canDeleteLocal(item, serverCopy);
  const deleted = await d.onUploaded(item, { serverCopy, mayDeleteLocal });
  drop(item.id);
  res.uploaded++;
  if (deleted) res.deletedLocal++;
}

/** @param {Run} run @param {Item} it @returns {Promise<import("./run.js").Ended>} */
async function sendFile(run, it) {
  const { d, res } = run;
  const uid = d.uidOf(it.athleteId);
  if (!uid) {
    // network: false, because this null status is not a lost connection: it counts as a failed try
    run.record(it.id, { ok: false, status: null, network: false, error: "the athlete has not been sent yet" });
    return null;
  }
  const file = await fileToSend(run, it);
  if (!file) return null;
  const o = await upload(run, it, uid, file);
  // told to stop in the middle of a file: not a failure, the item stays as it was and the next run resumes from the
  // server's offset
  if (o.stopped) return "stopped";
  run.record(it.id, o);
  const now = run.queue().find(i => i.id === it.id);
  if (now && now.state === "done") {
    if (o.serverCopy) await uploaded(run, now, o.serverCopy);
    else run.drop(it.id); // confirmed with no copy to compare: nothing more can be said, the item is finished
    return null;
  }
  if (isAuth(o.status)) return run.refused("upload");
  if (!o.ok && now && now.state === "failed") {
    res.problems.push(`A ${it.kind} could not be sent: ${o.error || o.status}.`);
    d.log({ code: "SYNC_UPLOAD_FAILED", id: it.id, status: o.status, error: String(o.error || "").slice(0, 120) });
  }
  return null;
}

/** @param {Run} run @returns {Promise<import("./run.js").Ended>} */
export async function sendFiles(run) {
  if (!run.keyOk) return null; // the server could not check a signature
  queueFiles(run);
  for (let it = run.due("video", "photo"); it && !run.d.shouldStop(); it = run.due("video", "photo")) {
    const ended = await sendFile(run, it);
    if (ended) return ended;
  }
  return null;
}
