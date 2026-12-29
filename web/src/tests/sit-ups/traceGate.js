// The sit-up angle trace (the trace module of the debug build) is a debug aid that writes numbers only. Owner
// decision 9 Dec 2026: it is off unless an explicit debug setting is switched on, and it exists in debug builds
// only (the module is not shipped in a release build). Pure: the storage and the module loader are passed in, so
// release and debug builds can both be tested.

/** The local setting (this phone only, never synced or exported). Stored as the string "1" when on. */
export const SITUP_TRACE_SETTING_KEY = "bfa_debug_situp_trace";

/**
 * @typedef {{getItem: (k: string) => string|null, setItem: (k: string, v: string) => void, removeItem: (k:
 *   string) => void}} KeyValueStore
 */

/**
 * Is the debug setting on? Off with nothing stored, with any other value, with no storage, and when storage fails.
 * @param {KeyValueStore|null|undefined} storage
 * @returns {boolean}
 */
export function sitTraceSettingOn(storage) {
  try {
    return !!storage && storage.getItem(SITUP_TRACE_SETTING_KEY) === "1";
  } catch {
    return false;
  } // a blocked store means "off"
}

/**
 * Switch the setting.
 * @param {KeyValueStore|null|undefined} storage
 * @param {boolean} on
 * @returns {{ok: true}|{ok: false, message: string}}
 */
export function setSitTraceSetting(storage, on) {
  try {
    if (!storage) return { ok: false, message: "no storage" };
    if (on) storage.setItem(SITUP_TRACE_SETTING_KEY, "1");
    else storage.removeItem(SITUP_TRACE_SETTING_KEY);
    return { ok: true };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Open a trace for one sit-up attempt: only with the setting on, and only if the debug module can be loaded (a
 * release build has no such module).
 * @template M
 * @param {{enabled: boolean, load: () => Promise<M>, log: (level: string, code: string, data: Record<string,
 *   unknown>) => void}} a
 * @returns {Promise<{mod: M, rows: unknown[]}|null>} null when there is to be no trace
 */
export async function openSitTrace({ enabled, load, log }) {
  if (!enabled) return null;
  try {
    return { mod: await load(), rows: [] };
  } catch (e) {
    log("info", "SITUP_TRACE_OFF", { detail: e instanceof Error ? e.message : String(e) });
    return null;
  }
}
