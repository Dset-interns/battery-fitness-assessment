// What the page does with the sync queue and the sent-marks when an athlete is removed, as pure rules so they are
// tested by behaviour (tests/data/sync/removal.test.js). Why: a removal queues the withdrawal of the athlete's copy on
// the server (consent withdrawal must reach the server, fail closed), and a sync run that was already in flight
// must neither lose that withdrawal nor give a removed athlete back a server id or a "sent" mark (senior review
// MAJOR-1).
import { enqueue } from "./queue.js";
/** @typedef {import("./queue.js").Item} Item */

/**
 * May an athlete be removed right now? Not while a sync run is in progress: the run may be sending that
 * athlete's data this moment.
 * @param {{syncing: boolean}} o
 * @returns {{blocked: false}|{blocked: true, code: "REMOVE_WHILE_SYNCING", en: string, hi: string}}
 */
export function removalBlocked({ syncing }) {
  return syncing
    ? {
        blocked: true,
        code: "REMOVE_WHILE_SYNCING",
        en: "Data is being sent to the server. Wait until it finishes, then remove the athlete.",
        hi: "डेटा सर्वर को भेजा जा रहा है। भेजना पूरा होने तक रुकें, फिर एथलीट को हटाएँ।",
      }
    : { blocked: false };
}

/**
 * The queue after an athlete is removed: nothing more of this athlete is sent, and the erase of the server's
 * copy is queued when the server ever received the athlete.
 * @param {Item[]} queue @param {string|number} athleteId @param {string|undefined} serverUid the server's id
 *   for the athlete, if it was ever sent
 * @returns {Item[]}
 */
export function queueAfterRemoval(queue, athleteId, serverUid) {
  const rest = queue.filter(i => String(i.athleteId) !== String(athleteId));
  return serverUid ? enqueue(rest, [{ kind: "withdrawal", athleteId, key: serverUid }]).queue : rest;
}

/**
 * What the server's answer to a batch may be written down for: only athletes that still exist on the phone get
 * a fingerprint and a server id. An athlete removed during the run, whom the server nevertheless received, is
 * returned in `orphans` so the page can queue the erase of that copy.
 * @param {{ids: Array<string|number>, fps: Record<string, string>, uids: Record<string, string>}} sent
 * @param {Set<string|number>} existing the ids of the athletes that are on the phone now
 * @returns {{fps: Record<string, string>, uids: Record<string, string>, orphans: Array<{athleteId: string, uid:
 *   string}>}}
 */
export function batchSentEffects(sent, existing) {
  const has = (/** @type {string|number} */ id) =>
    existing.has(id) || existing.has(String(id)) || [...existing].some(e => String(e) === String(id));
  /** @type {Record<string, string>} */ const fps = {};
  /** @type {Record<string, string>} */ const uids = {};
  /** @type {Array<{athleteId: string, uid: string}>} */ const orphans = [];
  for (const [id, fp] of Object.entries(sent.fps)) if (has(id)) fps[id] = fp;
  for (const [id, uid] of Object.entries(sent.uids)) {
    if (has(id)) uids[id] = uid;
    else orphans.push({ athleteId: id, uid });
  }
  return { fps, uids, orphans };
}
