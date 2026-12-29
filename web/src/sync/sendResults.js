// Sync, step 2: the phone's signing key, then the results of the athletes that changed.
import { enqueue } from "./queue.js";
import { answer, isAuth, post } from "./run.js";
import { RESULTS_BATCH } from "./runner.js";

/** @typedef {import("./run.js").Run} Run */
/** @typedef {{id: number|string, fp: string}} Changed */

/**
 * One "results" item is in the queue while something changed, none when nothing did.
 * @param {Run} run
 * @param {number} changed
 */
function queueResults(run, changed) {
  const queued = run.queue().some(i => i.kind === "results");
  if (changed && !queued) run.keep(q => enqueue(q, [{ kind: "results", athleteId: "all" }]).queue);
  if (!changed && queued) run.keep(q => q.filter(i => i.kind !== "results"));
}

/**
 * What the server took of one batch. A rejected athlete is NOT marked as sent; its fingerprint is remembered
 * (src/sync/refusals.js).
 * @param {Run} run @param {Changed[]} chunk @param {any} out
 */
function noteAnswer({ d, res }, chunk, out) {
  const rejected = Array.isArray(out && out.rejected) ? out.rejected : [];
  const refused = new Set(rejected.map((/** @type {{local_id: unknown}} */ x) => String(x && x.local_id)));
  const prints = (/** @type {Changed[]} */ list) => Object.fromEntries(list.map(c => [String(c.id), c.fp]));
  const accepted = Number(out && out.accepted_athletes) || 0;
  const attempts = Number(out && out.attempts_upserted) || 0;
  d.onBatchSent({
    ids: chunk.map(c => c.id),
    fps: prints(chunk.filter(c => !refused.has(String(c.id)))),
    refusedFps: prints(chunk.filter(c => refused.has(String(c.id)))),
    uids: out && out.athlete_uids && typeof out.athlete_uids === "object" ? out.athlete_uids : {},
    accepted,
    attempts,
    rejected,
  });
  res.athletes += accepted;
  res.attempts += attempts;
  res.rejected.push(...rejected);
}

/**
 * Sends the batches; the first answer that is not ok ends it and is returned.
 * @param {Run} run
 * @param {Changed[]} changed
 */
async function sendBatches(run, changed) {
  const { d } = run;
  for (let i = 0; i < changed.length && !d.shouldStop(); i += RESULTS_BATCH) {
    const chunk = changed.slice(i, i + RESULTS_BATCH);
    const r = await post(run, "/v1/sync", await d.buildBatch(chunk.map(c => c.id)));
    if (!r.ok) return r;
    noteAnswer(run, chunk, await r.json());
  }
  return null;
}

/**
 * The server must know the phone's key before it can check a signed video.
 * @param {Run} run @param {string} itemId @returns {Promise<"ok"|"auth"|"wait">} auth: the key of the app was refused;
 *   wait: no connection
 */
async function registerKey(run, itemId) {
  const { d, res } = run;
  const reg = await d.registerKey();
  if (reg.ok) return "ok";
  if (reg.auth) {
    run.record(itemId, { ok: false, status: 401, error: "the server refused the key" });
    return "auth";
  }
  if (reg.retry) {
    run.record(itemId, { ok: false, status: null, error: "could not register the signing key: no connection" });
    res.problems.push("No connection to the server.");
    return "wait";
  }
  run.keyOk = false;
  res.problems.push(`The signing key could not be registered (${reg.code || "unknown"}): videos will not be sent.`);
  d.log({ code: "SYNC_KEY_NOT_REGISTERED", reason: reg.code || "" });
  return "ok";
}

/** @param {Run} run @returns {Promise<import("./run.js").Ended>} */
export async function sendResults(run) {
  const { d, res } = run;
  const changed = d.changedAthletes();
  queueResults(run, changed.length);
  const item = run.due("results");
  if (!item || !changed.length) return null;
  const key = await registerKey(run, item.id);
  if (key === "auth") return run.refused("signing key");
  if (key === "wait") return null;
  const failure = await sendBatches(run, changed);
  if (!failure) {
    if (!d.shouldStop()) run.drop(item.id);
    return null;
  }
  run.record(item.id, answer(failure));
  if (isAuth(failure.status)) return run.refused("results");
  res.problems.push(
    failure.status === null ? "No connection to the server." : `The server answered ${failure.status} to the results.`,
  );
  return null;
}
