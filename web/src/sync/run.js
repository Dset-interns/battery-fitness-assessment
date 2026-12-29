// One sync run: the queue it works on, and how it ends. Each step is a file of its own.
import { isDue } from "./backoff.js";
import { recordOutcome, summary } from "./queue.js";

/** @typedef {import("./runner.js").SyncDeps} SyncDeps */
/** @typedef {import("./runner.js").SyncResult} SyncResult */
/** @typedef {import("./queue.js").Item} Item */
/** @typedef {ReturnType<typeof newRun>} Run */
/** @typedef {"auth"|"stopped"|null} Ended a step ends the run with this outcome; null: go on */

/** The server refused the key. @param {number|null} status */
export const isAuth = status => status === 401 || status === 403;

/** @param {SyncDeps} d @param {SyncResult} res */
export function newRun(d, res) {
  // The page may change its queue while a run is awake (an athlete is removed and a withdrawal is queued during an
  // upload). So the run never keeps its own copy: every read takes the page's current queue and every change is applied
  // to that current queue and handed back, by item id (senior review MAJOR-1).
  const queue = () => d.getQueue();
  /** @param {(q: Item[]) => Item[]} change */
  const keep = change => {
    d.setQueue(change(queue()));
  };
  return {
    d,
    res,
    queue,
    keep,
    /** the server knows the phone's signing key, so videos can be sent */
    keyOk: true,
    jsonHeaders: { ...d.headers, "content-type": "application/json" },
    drop: (/** @type {string} */ id) => keep(q => q.filter(i => i.id !== id)),
    /**
     * @param {string} id
     * @param {{ok: boolean, status: number|null, retryAfter?: string|null, error?: string, confirmed?: boolean,
     *   network?: boolean}} o
     */
    record: (id, o) => keep(q => recordOutcome(q, id, o, d.now(), d.random)),
    /** The first item of these kinds whose time has come. @param {Item["kind"][]} kinds */
    due: (...kinds) => queue().find(i => kinds.includes(i.kind) && isDue(i, d.now())),
    /** @param {SyncResult["outcome"]} outcome */
    finish: outcome => {
      res.outcome = outcome;
      res.queue = summary(queue());
      return res;
    },
    /** @param {string} what @returns {"auth"} */
    refused: what => {
      res.problems.push(`The server refused the key (${what}).`);
      d.log({ code: "SYNC_AUTH_REFUSED", what });
      return "auth";
    },
  };
}

/**
 * Sends JSON. Never throws: without a connection the status is null.
 * @param {Run} run @param {string} path @param {unknown} body
 * @returns {Promise<{ok: boolean, status: number|null, retryAfter: string|null, json: () => Promise<any>,
 *   error?: string}>}
 */
export async function post({ d, jsonHeaders }, path, body) {
  try {
    const r = await d.fetchFn(d.base + path, { method: "POST", headers: jsonHeaders, body: JSON.stringify(body) });
    return {
      ok: r.ok,
      status: r.status,
      retryAfter: r.headers.get("retry-after"),
      json: () => r.json(),
      ...(r.ok ? {} : { error: (await r.text().catch(() => "")).slice(0, 200) }),
    };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    return { ok: false, status: null, retryAfter: null, json: async () => ({}), error };
  }
}

/**
 * What the queue keeps of an answer.
 * @param {{ok: boolean, status: number|null, retryAfter: string|null, error?: string}} r
 */
export const answer = r => ({
  ok: r.ok,
  status: r.status,
  retryAfter: r.retryAfter,
  ...(r.error ? { error: r.error } : {}),
});
