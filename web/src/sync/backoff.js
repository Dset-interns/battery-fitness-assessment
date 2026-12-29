// When to try an upload again (the sync queue, S-SYNC): exponential backoff with jitter, the server's Retry-After
// honoured, and a clear rule for which failures are worth retrying at all. Pure: the clock and the random source
// are passed in.

/** First wait, in ms. Own design; tune from the field. */
export const BASE_DELAY_MS = 2_000;

/**
 * The longest wait between tries, in ms: a phone back in range is tried again within a quarter of an hour at
 * the latest. Own design.
 */
export const MAX_DELAY_MS = 15 * 60_000;

/**
 * After this many failed tries an item is parked as failed and shown to the assessor, who can retry it by hand.
 * Own design. A try that got no answer at all (no connection) is not a failed try (sync fix T1): it is counted
 * apart, so a phone that is out of range for a day does not park its queue. A withdrawal is never parked (see
 * `neverPark` below).
 */
export const MAX_ATTEMPTS = 12;

/**
 * A Retry-After longer than this is not obeyed blindly (a server bug or an attack could park the queue for
 * days): the cap applies.
 */
export const MAX_RETRY_AFTER_MS = 60 * 60_000;

/**
 * Parse an HTTP Retry-After header: a number of seconds, or an HTTP date. Returns the wait in ms, or null if it
 * cannot be read.
 * @param {string|null|undefined} value
 * @param {number} nowMs
 * @returns {number|null}
 */
export function parseRetryAfter(value, nowMs) {
  if (value === null || value === undefined) return null;
  const v = String(value).trim();
  if (/^\d+$/.test(v)) return Math.min(Number(v) * 1000, MAX_RETRY_AFTER_MS);
  // the HTTP date form (IMF-fixdate); the date parser alone accepts rubbish such as "12abc"
  if (!/^[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(v)) return null;
  const at = Date.parse(v);
  if (!Number.isFinite(at)) return null;
  return Math.min(Math.max(0, at - nowMs), MAX_RETRY_AFTER_MS);
}

/**
 * Is it worth trying again? A network error and a server that is busy or down are; a request the server
 * rejected for what it contains (400, 401, 403, 404, 409, 413, 422) is not: sending it again gives the same
 * answer. A 401 or 403 needs the key fixed, not a retry.
 * @param {number|null} status the HTTP status, or null when there was no response (offline, timeout)
 * @returns {boolean}
 */
export function isRetryable(status) {
  if (status === null) return true;
  if (status === 408 || status === 425 || status === 429) return true;
  return status >= 500 && status !== 501;
}

/**
 * Did this try get no answer because the connection is missing? A status of null means that, unless the caller
 * says otherwise (`network: false`: a null status for another reason, such as "the athlete has not been sent
 * yet", which is an ordinary failed try).
 * @param {{ok?: boolean, status: number|null, network?: boolean}} outcome
 * @returns {boolean}
 */
export function isNoConnection(outcome) {
  return outcome.status === null && outcome.network !== false;
}

/**
 * How long to wait before try number `failures + 1`. Full jitter between half and the whole of the exponential
 * step, so a hundred phones that come back together do not all retry at the same instant; never less than the
 * server's Retry-After.
 * @param {{failures: number, retryAfterMs?: number|null, random?: () => number}} a failures: tries that have
 *   failed so far (1 after the first)
 * @returns {number} ms
 */
export function nextDelayMs({ failures, retryAfterMs = null, random = Math.random }) {
  const n = Math.max(1, Math.floor(failures));
  const step = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (n - 1));
  const jittered = Math.round(step * (0.5 + 0.5 * random()));
  return Math.max(jittered, retryAfterMs ?? 0);
}

/**
 * @typedef {object} QueueItem
 * @property {"pending"|"waiting"|"done"|"failed"} state
 * @property {number} failures tries the server answered (or the phone could not make for another reason) and
 *   that failed: the 12-try limit counts these
 * @property {number} [networkFailures] tries that got no answer because there was no connection: they lengthen
 *   the wait but never count toward the limit
 * @property {number} [notBefore] ms since the epoch: do not try before this
 * @property {string} [lastError]
 */
/**
 * The state of a queue item after a try. A try with no connection (isNoConnection) lengthens the wait but is
 * not counted toward MAX_ATTEMPTS and never parks the item (sync fix T1). With `neverPark` (a withdrawal:
 * consent withdrawal must reach the server) nothing parks the item: not a request the server will never accept,
 * not the number of tries. It keeps waiting, at most MAX_DELAY_MS between tries, until the server confirms.
 * @param {QueueItem} item
 * @param {{ok: boolean, status: number|null, retryAfter?: string|null, error?: string, network?: boolean}}
 *   outcome
 * @param {number} nowMs
 * @param {() => number} [random]
 * @param {{neverPark?: boolean}} [opts]
 * @returns {QueueItem}
 */
export function afterAttempt(item, outcome, nowMs, random = Math.random, opts = {}) {
  if (outcome.ok) return { state: "done", failures: item.failures };
  const offline = isNoConnection(outcome);
  const apart = (item.networkFailures ?? 0) + (offline ? 1 : 0);
  const failures = item.failures + (offline ? 0 : 1);
  const lastError = outcome.error || (outcome.status === null ? "no connection" : `HTTP ${outcome.status}`);
  const counts = { failures, ...(apart ? { networkFailures: apart } : {}) };
  if (!opts.neverPark && !offline && (!isRetryable(outcome.status) || failures >= MAX_ATTEMPTS))
    return { state: "failed", ...counts, lastError };
  const wait = nextDelayMs({
    failures: failures + apart,
    retryAfterMs: parseRetryAfter(outcome.retryAfter, nowMs),
    random,
  });
  return { state: "waiting", ...counts, notBefore: nowMs + wait, lastError };
}

/**
 * Is this item due now? A new item and a failed-by-hand retry are; a waiting one only after notBefore; done and
 * failed never.
 * @param {QueueItem} item
 * @param {number} nowMs
 */
export const isDue = (item, nowMs) =>
  item.state === "pending" || (item.state === "waiting" && nowMs >= (item.notBefore ?? 0));
