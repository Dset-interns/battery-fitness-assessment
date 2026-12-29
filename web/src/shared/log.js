// Structured log for failures the user is told about. Nothing here prints: entries are kept in a small ring in
// memory so the About screen and a support report can show them, and tests can assert them. A failure that
// produces a message for the assessor must also produce an entry here (standard: no swallowed error).

/** @typedef {{ at: number, level: "info"|"warn"|"error", code: string, data: Record<string, unknown> }} LogEntry */

const MAX_ENTRIES = 200;

/** @type {LogEntry[]} */
const ring = [];

/** @type {Set<string>} codes already logged once (logOnce) */
const seen = new Set();

/**
 * @param {"info"|"warn"|"error"} level
 * @param {string} code stable identifier, for example POSE_MODEL_CORRUPT
 * @param {Record<string, unknown>} [data] small, free of personal data (no names, no ID numbers)
 * @param {() => number} [now] clock, injectable for tests
 */
export function logEvent(level, code, data = {}, now = Date.now) {
  ring.push({ at: now(), level, code, data });
  if (ring.length > MAX_ENTRIES) ring.shift();
}

/** @returns {LogEntry[]} a copy, oldest first */
export const getLog = () => ring.slice();

export function clearLog() {
  ring.length = 0;
  seen.clear();
}

/**
 * The text of a caught value, for a log entry: the message of an Error, otherwise the value as a string.
 * @param {unknown} e
 * @returns {string}
 */
export const errText = e => (e instanceof Error ? e.message : String(e));

/**
 * Log a failure the first time it happens and not again until `clearLog`: for a failure that can repeat on
 * every frame (a feature the phone does not have), where one entry says it and two hundred would push
 * everything else out of the ring.
 * @param {"info"|"warn"|"error"} level
 * @param {string} code
 * @param {Record<string, unknown>} [data]
 */
export function logOnce(level, code, data = {}) {
  if (seen.has(code)) return;
  seen.add(code);
  logEvent(level, code, data);
}
