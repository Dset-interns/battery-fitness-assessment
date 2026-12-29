// The upload queue: what has to reach the server, in what state it is, and when to try again. A reducer over plain
// data (the page keeps the list in storage), so every rule can be tested without a network:
// - an item is added once (its id is fixed by what it is), and only if it may be sent: an attempt whose
// declaration is UNSIGNED is never queued as a video;
// - a failed try is scheduled by backoff.js; when the phone is online again, items that were only waiting for the
// network are tried within seconds
// (the target is a sync within 30 s of reconnection), while items the server asked to wait (429, 503 with
// Retry-After) keep their wait;
// - a video is deleted from the phone only after the server has confirmed it with the same SHA-256 and size that
// the signed declaration carries. Pure: the clock and the random source are passed in.
import { afterAttempt, isDue, isNoConnection } from "./backoff.js";

/**
 * After the phone regains the network, items that were waiting for it are tried within this many ms (a spread,
 * so many phones do not arrive together). Own design: half of the 30 s target.
 */
export const RECONNECT_SPREAD_MS = 15_000;

/**
 * @typedef {object} Item
 * @property {string} id fixed by what the item is, so adding it twice does nothing
 * @property {"consent"|"results"|"video"|"photo"|"sidecar"|"withdrawal"} kind withdrawal: erase this athlete on
 *   the server (key is the server's id for the athlete, athleteId the local one)
 * @property {number|string} athleteId
 * @property {string} [testKey]
 * @property {number} [attemptNo]
 * @property {string} [key] the stored file's key (video, photo, sidecar)
 * @property {string} [sha256] what the signed declaration says the file hashes to (video, sidecar)
 * @property {number} [bytes]
 * @property {"pending"|"waiting"|"done"|"failed"} state
 * @property {number} failures
 * @property {number} [networkFailures] tries that found no connection (not counted toward the limit)
 * @property {number} [notBefore]
 * @property {string} [lastError]
 * @property {boolean} [waitingForNetwork] the last failure was "no connection": reconnection can bring the next
 *   try forward
 * @property {boolean} [confirmed] the server confirmed the stored copy (hash and size matched)
 */

/** @param {Pick<Item, "kind"|"athleteId"|"testKey"|"attemptNo">} p @returns {string} */
export const itemId = p => [p.kind, p.athleteId, p.testKey ?? "", p.attemptNo ?? ""].join(":");

/**
 * Add what is ready to send. Existing items are kept as they are (their state is not reset); an item that may
 * not be sent is returned in `refused` with the reason.
 * @param {Item[]} queue
 * @param {Array<Omit<Item, "state"|"failures"|"id"> & {signed?: boolean}>} incoming `signed` matters for videos
 *   and sidecars: false means the attempt's declaration is unsigned
 * @returns {{queue: Item[], added: string[], refused: Array<{id: string, reason: "unsigned_declaration"}>}}
 */
export function enqueue(queue, incoming) {
  const have = new Set(queue.map(i => i.id));
  const out = queue.slice();
  const added = [];
  const refused = [];
  for (const raw of incoming) {
    const { signed, ...rest } = raw;
    const id = itemId(rest);
    if ((rest.kind === "video" || rest.kind === "sidecar") && signed !== true) {
      refused.push({ id, reason: /** @type {const} */ ("unsigned_declaration") });
      continue;
    }
    if (have.has(id)) continue;
    have.add(id);
    added.push(id);
    out.push({ ...rest, id, state: "pending", failures: 0 });
  }
  return { queue: out, added, refused };
}

/**
 * The items to try now, oldest first, at most `limit` (the page sends them one by one).
 * @param {Item[]} queue
 * @param {number} now
 * @param {boolean} online
 * @param {number} [limit]
 */
export function due(queue, now, online, limit = 1) {
  return online ? queue.filter(i => isDue(i, now)).slice(0, limit) : [];
}

/**
 * Record the outcome of a try.
 * @param {Item[]} queue @param {string} id
 * @param {{ok: boolean, status: number|null, retryAfter?: string|null, error?: string, confirmed?: boolean,
 *   network?: boolean}} outcome confirmed: the server's answer carried the matching hash and size; network: false
 *   marks a null status that is not a lost connection
 * @param {number} now @param {() => number} [random]
 * @returns {Item[]}
 */
export function recordOutcome(queue, id, outcome, now, random = Math.random) {
  return queue.map(i => {
    if (i.id !== id) return i;
    const next = afterAttempt(
      {
        state: i.state,
        failures: i.failures,
        ...(i.networkFailures !== undefined ? { networkFailures: i.networkFailures } : {}),
        ...(i.notBefore !== undefined ? { notBefore: i.notBefore } : {}),
      },
      outcome,
      now,
      random,
      { neverPark: i.kind === "withdrawal" },
    );
    return {
      ...i,
      ...next,
      waitingForNetwork: next.state === "waiting" && isNoConnection(outcome),
      confirmed: outcome.ok && outcome.confirmed === true,
    };
  });
}

/**
 * The phone is online again: items that were waiting only for the network are tried within RECONNECT_SPREAD_MS;
 * an item the server told to wait keeps its wait.
 * @param {Item[]} queue
 * @param {number} now
 * @param {() => number} [random]
 */
export function reconnected(queue, now, random = Math.random) {
  return queue.map(i =>
    i.state === "waiting" && i.waitingForNetwork
      ? { ...i, notBefore: Math.min(i.notBefore ?? now, now + Math.floor(random() * RECONNECT_SPREAD_MS)) }
      : i,
  );
}

/** A failed item the assessor chose to retry by hand: back to the start. @param {Item[]} queue @param {string} id */
export function retryByHand(queue, id) {
  return queue.map(i =>
    i.id === id && i.state === "failed"
      ? { ...i, state: /** @type {const} */ ("pending"), failures: 0, networkFailures: 0, lastError: "" }
      : i,
  );
}

/**
 * A withdrawal is never parked (sync fix T1). One that an earlier version had parked as failed is made pending
 * again, so the next run sends it.
 * @param {Item[]} queue
 */
export function reviveWithdrawals(queue) {
  return queue.some(i => i.kind === "withdrawal" && i.state === "failed")
    ? queue.map(i =>
        i.kind === "withdrawal" && i.state === "failed"
          ? { ...i, state: /** @type {const} */ ("pending"), failures: 0, networkFailures: 0, lastError: "" }
          : i,
      )
    : queue;
}

/**
 * How many withdrawals the server has not yet confirmed (a confirmed one leaves the queue), for the banner that
 * says an athlete's erase is still waiting.
 * @param {Item[]} queue
 */
export function withdrawalsWaiting(queue) {
  return queue.filter(i => i.kind === "withdrawal" && i.state !== "done").length;
}

/**
 * May the local copy of a video be deleted? Only when the server has confirmed the same bytes that the signed
 * declaration describes. Fails closed.
 * @param {Item} item
 * @param {{sha256?: string, bytes?: number}|null|undefined} serverCopy what the server says it stored
 */
export function canDeleteLocal(item, serverCopy) {
  return (
    item.kind === "video" &&
    item.state === "done" &&
    item.confirmed === true &&
    !!item.sha256 &&
    !!serverCopy &&
    serverCopy.sha256 === item.sha256 &&
    typeof item.bytes === "number" &&
    serverCopy.bytes === item.bytes
  );
}

/** What the assessor sees: counts by state. @param {Item[]} queue */
export function summary(queue) {
  const s = { total: queue.length, pending: 0, waiting: 0, done: 0, failed: 0 };
  for (const i of queue) s[i.state]++;
  return s;
}
