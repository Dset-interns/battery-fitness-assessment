// Holding the app's data on the phone for at least 500 athletes, with no loss on a crash.
//
// The whole state used to be one JSON string in localStorage (about 5 MB in all, and one failing write loses
// everything). Here the state is split:
//   - "m"            small settings and the session (language, route, order, session, calibration, sync settings,
// ...), plus the order of the athletes and
//                    the list of withdrawn athletes (tombstones);
//   - "a:<id>"       ONE record per athlete: the athlete and all of that athlete's results.
// A change writes only the records that changed. Athlete records are written first and "m" last, each write is atomic
// (one IndexedDB put), so a kill
// at any moment leaves every athlete either as before or as after, never half written, and never lost.
// A withdrawn athlete is recorded as a tombstone in "m" BEFORE the record is deleted, and a tombstoned record found
// at the next start is deleted then:
// a kill during a withdrawal can never bring the athlete back.
//
// Pure apart from the key-value store it is given (IndexedDB in the page, a Map in tests).

/** @typedef {import("../web/src/storage/attemptStore.js").KeyValueStore} KeyValueStore */

export const META_KEY = "m";
export const ATHLETE_PREFIX = "a:";
/**
 * One athlete record may not be larger than this (characters of JSON): a sign something is wrong long before the
 * store is.
 */
export const MAX_ATHLETE_RECORD_CHARS = 512 * 1024;

/** @param {string|number} id */ export const athleteKey = id => ATHLETE_PREFIX + id;

/**
 * @typedef {object} AppStateLike
 * @property {Array<{id: number|string}>} athletes
 * @property {Record<string, any>} results  keyed `${athleteId}:${testKey}`
 */

/**
 * Split the state into the small meta and one record per athlete.
 * @param {AppStateLike & Record<string, any>} state
 * @param {string[]} [tombstones]  athlete ids withdrawn so far
 * @returns {{meta: Record<string, any>, records: Map<string, {athlete: any, results: Record<string, any>}>}}
 */
export function splitState(state, tombstones = []) {
  const { athletes, results, ...rest } = state;
  /** @type {Map<string, {athlete: any, results: Record<string, any>}>} */
  const records = new Map();
  for (const a of athletes) records.set(athleteKey(a.id), { athlete: a, results: {} });
  for (const [ck, r] of Object.entries(results || {})) {
    const id = ck.slice(0, ck.indexOf(":"));
    const rec = records.get(athleteKey(id)) ?? [...records.entries()].find(([k]) => k === athleteKey(id))?.[1];
    if (rec) rec.results[ck] = r; // a result with no athlete is dropped (it could never be shown)
  }
  return {
    meta: { ...rest, athleteOrder: athletes.map(a => a.id), tombstones: [...new Set(tombstones.map(String))] },
    records,
  };
}

/**
 * Put the state back together. Athletes come in the stored order; a record that is not in the order list (the kill
 * came between the record and the meta)
 * is added at the end; a tombstoned athlete is never returned.
 * @param {Record<string, any>} meta @param {Map<string, {athlete: any, results: Record<string, any>}>} records
 * @returns {AppStateLike & Record<string, any>}
 */
export function joinState(meta, records) {
  const { athleteOrder = [], tombstones = [], ...rest } = meta;
  const dead = new Set(tombstones.map(String));
  /** @type {any[]} */ const athletes = [];
  const seen = new Set();
  for (const id of athleteOrder) {
    const r = records.get(athleteKey(id));
    if (r && !dead.has(String(id))) {
      athletes.push(r.athlete);
      seen.add(athleteKey(id));
    }
  }
  for (const [k, r] of [...records.entries()].sort(([a], [b]) => a.localeCompare(b)))
    if (!seen.has(k) && !dead.has(String(r.athlete.id))) athletes.push(r.athlete);
  /** @type {Record<string, any>} */ const results = {};
  for (const a of athletes) Object.assign(results, records.get(athleteKey(a.id))?.results);
  return { ...rest, athletes, results };
}

export class StateStore {
  /** @param {KeyValueStore} kv */
  constructor(kv) {
    this.kv = kv;
    /** @type {Map<string, string>} what is on disk, as JSON: a record is written only when its JSON differs */
    this.written = new Map();
    /** @type {Set<string>} */ this.tombstones = new Set();
  }

  /**
   * Read everything. A tombstoned record found on disk is deleted now.
   * @returns {Promise<(AppStateLike & Record<string, any>)|null>} null when nothing is stored
   */
  async load() {
    const meta = await this.kv.get(META_KEY);
    const keys = await this.kv.keys(ATHLETE_PREFIX);
    if (!meta && !keys.length) return null;
    this.tombstones = new Set((meta?.tombstones ?? []).map(String));
    /** @type {Map<string, {athlete: any, results: Record<string, any>}>} */ const records = new Map();
    for (const k of keys) {
      const rec = await this.kv.get(k);
      if (!rec || !rec.athlete) {
        await this.kv.del(k);
        continue;
      }
      if (this.tombstones.has(String(rec.athlete.id))) {
        await this.kv.del(k);
        continue;
      }
      records.set(k, rec);
      this.written.set(k, JSON.stringify(rec));
    }
    this.written.set(META_KEY, JSON.stringify(meta ?? {}));
    return joinState(meta ?? {}, records);
  }

  /**
   * Write what changed. Athlete records first, the meta last. `withdrawn` lists athlete ids erased by consent
   * withdrawal: the tombstone goes into the meta first.
   * Returns what was written, or the error (a full store, for instance); nothing in memory is touched.
   * @param {AppStateLike & Record<string, any>} state @param {{withdrawn?: Array<string|number>}} [opt]
   * @returns {Promise<{ok: true, wrote: string[]} | {ok: false, error: unknown, wrote: string[]}>}
   */
  async flush(state, opt = {}) {
    /** @type {string[]} */ const wrote = [];
    try {
      for (const id of opt.withdrawn ?? []) this.tombstones.add(String(id));
      const { meta, records } = splitState(state, [...this.tombstones]);
      const withdrawn = (opt.withdrawn ?? []).map(String);
      if (withdrawn.length) {
        // the tombstone is durable before anything is deleted
        const m = JSON.stringify(meta);
        await this.kv.put(META_KEY, meta);
        this.written.set(META_KEY, m);
        wrote.push(META_KEY);
        for (const id of withdrawn) {
          const k = athleteKey(id);
          await this.kv.del(k);
          this.written.delete(k);
          wrote.push("-" + k);
        }
      }
      for (const [k, rec] of records) {
        const json = JSON.stringify(rec);
        if (json.length > MAX_ATHLETE_RECORD_CHARS)
          throw new Error(`the record of athlete ${rec.athlete.id} is ${json.length} characters`);
        if (this.written.get(k) !== json) {
          await this.kv.put(k, rec);
          this.written.set(k, json);
          wrote.push(k);
        }
      }
      const mJson = JSON.stringify(meta);
      if (this.written.get(META_KEY) !== mJson) {
        await this.kv.put(META_KEY, meta);
        this.written.set(META_KEY, mJson);
        wrote.push(META_KEY);
      }
      return { ok: true, wrote };
    } catch (error) {
      return { ok: false, error, wrote };
    }
  }
}

/**
 * Move a state that was kept as one JSON string (localStorage, schema before 3 Dec) into the store. Returns the
 * parsed state, or null when the string is not a
 * usable state. Does nothing to the old copy: the page deletes it only after the new copy has been read back and
 * found equal.
 * @param {StateStore} store @param {string|null} legacyJson
 */
export async function migrateLegacy(store, legacyJson) {
  if (!legacyJson) return null;
  let parsed;
  try {
    parsed = JSON.parse(legacyJson);
  } catch {
    return null;
  }
  if (!parsed || !Array.isArray(parsed.athletes) || typeof parsed.results !== "object") return null;
  const r = await store.flush(parsed);
  return r.ok ? parsed : null;
}
