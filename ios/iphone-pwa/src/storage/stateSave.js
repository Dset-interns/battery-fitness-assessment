// Saving the app state to the phone's storage without ever taking the app down, and the copy of the old state (KI-009).
//
// At the first start after the update the page keeps the raw text of a state of schema 1 under a second key (`LEGACY_BACKUP_KEY`), as a safety
// net for the migration. That copy holds personal data, so two rules follow from it (CTO review of structured-results, conditions C1 and C2):
//   - removing an athlete deletes the whole copy first, and if that fails nothing is removed (fail closed, `dropLegacyBackup`);
//   - the copy shares the storage quota with the live state, so a save that fails drops the copy and tries once more, and if it still fails the
//     page is told with a result and keeps drawing; it never throws into the screen (`saveState`).
//
// Pure apart from the `storage` object it is given (localStorage in the page, a fake in tests). Nothing here uses the clock or a global.

/** @typedef {{getItem: (k: string) => string|null, setItem: (k: string, v: string) => void, removeItem: (k: string) => void}} KeyStorage */
/** @typedef {(level: "info"|"warn"|"error", code: string, data?: Record<string, unknown>) => void} LogFn */

/** @param {unknown} e @returns {string} */
const textOf = e => (e instanceof Error ? e.message : String(e));

/**
 * Delete the copy of the old state. Succeeds when the copy is gone afterwards (also when there was none); a delete that throws, or that leaves
 * the copy in place, is a failure and is logged. The log holds no personal data.
 * @param {KeyStorage} storage
 * @param {string} key
 * @param {LogFn} log
 * @param {"athlete_removed"|"storage_full"} why
 * @returns {{ok: boolean, existed: boolean}}
 */
export function dropLegacyBackup(storage, key, log, why) {
  try {
    const existed = storage.getItem(key) !== null;
    if (!existed) return { ok: true, existed: false };
    storage.removeItem(key);
    if (storage.getItem(key) !== null) throw new Error("the copy is still there after the delete");
    log("info", "MIGRATE_BACKUP_DROPPED", { why });
    return { ok: true, existed: true };
  } catch (e) {
    log("error", "MIGRATE_BACKUP_DROP_FAILED", { message: textOf(e) });
    return { ok: false, existed: true };
  }
}

/**
 * Write the state. If the storage refuses, drop the copy of the old state (when there is one) and try once more. Never throws.
 * @param {KeyStorage} storage
 * @param {{stateKey: string, backupKey: string, json: string, log: LogFn}} o
 * @returns {{ok: boolean, droppedBackup: boolean, error?: string}}
 */
export function saveState(storage, { stateKey, backupKey, json, log }) {
  try {
    storage.setItem(stateKey, json);
    return { ok: true, droppedBackup: false };
  } catch (first) {
    let dropped = false;
    try { dropped = dropLegacyBackup(storage, backupKey, log, "storage_full").existed && storage.getItem(backupKey) === null; } catch (e) { return { ok: false, droppedBackup: false, error: textOf(e) }; }
    if (!dropped) return { ok: false, droppedBackup: false, error: textOf(first) };
    try {
      storage.setItem(stateKey, json);
      return { ok: true, droppedBackup: true };
    } catch (second) {
      return { ok: false, droppedBackup: true, error: textOf(second) };
    }
  }
}

/** A failed save is told to the user again no sooner than this (ms): often enough not to be missed, rarely enough not to bury the screen. Own design value, TUNABLES.md. */
export const SAVE_TELL_AGAIN_MS = 30_000;

/**
 * Remembers whether saving is failing, so that a failure is logged once per run of failures and told to the user at most every
 * SAVE_TELL_AGAIN_MS (a save is tried on every redraw; a message and a log entry per try would bury the screen and the log).
 * @returns {{note: (ok: boolean, nowMs: number) => {log: boolean, tell: boolean}}}
 */
export function createSaveWatch() {
  let failing = false, toldAt = -Infinity;
  return {
    note(ok, nowMs) {
      if (ok) { failing = false; toldAt = -Infinity; return { log: false, tell: false }; }
      const log = !failing; failing = true;
      const tell = nowMs - toldAt >= SAVE_TELL_AGAIN_MS;
      if (tell) toldAt = nowMs;
      return { log, tell };
    },
  };
}
