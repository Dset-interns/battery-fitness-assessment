// Round 3 of structured-results (CTO conditions C1, C2 and T5): the copy of the old state (KI-009) is deleted with the athlete, never lets a save
// take the app down, and is written only when there is something to recover. Synthetic data and a fake storage only.
import { describe, it, expect } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "./helpers/legacy.js";
import { dropLegacyBackup, saveState, createSaveWatch, SAVE_TELL_AGAIN_MS } from "@src/storage/stateSave.js";
import { legacyBackupDecision, LEGACY_BACKUP_KEY } from "@src/core/migrate.js";

const STATE_KEY = "sai_ios_state_v5";

/** A localStorage that holds at most `quota` characters in all and can be told to refuse a delete. */
class FakeStorage {
  /** @param {number} [quota] */
  constructor(quota = Infinity) { /** @type {Map<string, string>} */ this.m = new Map(); this.quota = quota; this.failRemove = false; this.failAll = false; }
  /** @param {string} k */ getItem(k) { return this.m.has(k) ? /** @type {string} */ (this.m.get(k)) : null; }
  /** @param {string} k @param {string} v */
  setItem(k, v) {
    if (this.failAll) throw Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" });
    const others = [...this.m].filter(([key]) => key !== k).reduce((n, [, x]) => n + x.length, 0);
    if (others + v.length > this.quota) throw Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" });
    this.m.set(k, v);
  }
  /** @param {string} k */
  removeItem(k) { if (this.failRemove) throw new Error("storage is locked"); this.m.delete(k); }
}
/** @returns {{log: (level: string, code: string, data?: any) => void, entries: Array<{level: string, code: string, data: any}>}} */
const logger = () => { const entries = /** @type {any[]} */ ([]); return { entries, log: (level, code, data) => { entries.push({ level, code, data }); } }; };

describe("dropLegacyBackup (C1)", () => {
  it("deletes the whole copy and says so in the log, without any personal data", () => {
    const s = new FakeStorage(); s.setItem(LEGACY_BACKUP_KEY, JSON.stringify({ athletes: [{ name: "Riya" }] }));
    const l = logger();
    expect(dropLegacyBackup(s, LEGACY_BACKUP_KEY, l.log, "athlete_removed")).toEqual({ ok: true, existed: true });
    expect(s.getItem(LEGACY_BACKUP_KEY)).toBeNull();
    expect(l.entries).toEqual([{ level: "info", code: "MIGRATE_BACKUP_DROPPED", data: { why: "athlete_removed" } }]);
  });
  it("no copy is not a failure and is not logged", () => {
    const l = logger();
    expect(dropLegacyBackup(new FakeStorage(), LEGACY_BACKUP_KEY, l.log, "athlete_removed")).toEqual({ ok: true, existed: false });
    expect(l.entries).toEqual([]);
  });
  it("a delete that throws is a failure, logged with the message", () => {
    const s = new FakeStorage(); s.setItem(LEGACY_BACKUP_KEY, "x"); s.failRemove = true;
    const l = logger();
    expect(dropLegacyBackup(s, LEGACY_BACKUP_KEY, l.log, "athlete_removed").ok).toBe(false);
    expect(l.entries).toEqual([{ level: "error", code: "MIGRATE_BACKUP_DROP_FAILED", data: { message: "storage is locked" } }]);
  });
  it("a delete that returns but leaves the copy there is also a failure", () => {
    const s = new FakeStorage(); s.setItem(LEGACY_BACKUP_KEY, "x"); s.removeItem = () => {};
    expect(dropLegacyBackup(s, LEGACY_BACKUP_KEY, () => {}, "athlete_removed").ok).toBe(false);
  });
});

describe("saveState (C2)", () => {
  const save = (/** @type {FakeStorage} */ s, json = "{}") => { const l = logger(); return { r: saveState(s, { stateKey: STATE_KEY, backupKey: LEGACY_BACKUP_KEY, json, log: l.log }), l }; };
  it("a save that works is just a save", () => {
    const s = new FakeStorage(); const { r, l } = save(s, '{"a":1}');
    expect([r.ok, r.droppedBackup, s.getItem(STATE_KEY), l.entries]).toEqual([true, false, '{"a":1}', []]);
  });
  it("a full storage: the copy is dropped, the save is tried once more and works", () => {
    const s = new FakeStorage(100); s.setItem(LEGACY_BACKUP_KEY, "c".repeat(90));
    const { r, l } = save(s, "s".repeat(60));
    expect([r.ok, r.droppedBackup, s.getItem(LEGACY_BACKUP_KEY), s.getItem(STATE_KEY)?.length]).toEqual([true, true, null, 60]);
    expect(l.entries.map(e => e.code)).toEqual(["MIGRATE_BACKUP_DROPPED"]);
    expect(l.entries[0].data).toEqual({ why: "storage_full" });
  });
  it("still full after the copy is gone: no throw, ok false with the error, the copy is gone", () => {
    const s = new FakeStorage(10); s.setItem(LEGACY_BACKUP_KEY, "c");
    const { r } = save(s, "s".repeat(60));
    expect([r.ok, r.droppedBackup, s.getItem(LEGACY_BACKUP_KEY)]).toEqual([false, true, null]);
    expect(r.error).toMatch(/quota/);
  });
  it("full with no copy: no throw, no second try, ok false", () => {
    const s = new FakeStorage(10); const { r } = save(s, "s".repeat(60));
    expect([r.ok, r.droppedBackup]).toEqual([false, false]);
  });
  it("a copy that cannot be deleted: no throw, ok false", () => {
    const s = new FakeStorage(100); s.setItem(LEGACY_BACKUP_KEY, "c".repeat(90)); s.failRemove = true;
    const { r, l } = save(s, "s".repeat(60));
    expect(r.ok).toBe(false);
    expect(l.entries.map(e => e.code)).toEqual(["MIGRATE_BACKUP_DROP_FAILED"]);
  });
});

describe("the copy is written only when the old state has results to migrate (T5)", () => {
  const result = { valid: true, value: 1, unit: "cm", confidence: "GREEN", method: "Assessor Protocol Entry", audit: [] };
  const old = (/** @type {any} */ results) => ({ lang: "en", athletes: [{ id: 1, name: "A" }], results });
  it("keep: at least one result of schema 1", () => {
    const st = old({ "1:height": result }); expect(legacyBackupDecision(JSON.stringify(st), st)).toBe("keep");
  });
  it("not needed: no results, an empty results, no results key, or only results that are already structured", () => {
    for (const st of [old({}), { lang: "en", athletes: [{ id: 1, name: "A" }] }, old({ "1:height": { ...result, reasons: [], method: null, audit: [] } }), old({ k: 5 }), old({ k: null })]) {
      expect(legacyBackupDecision(JSON.stringify(st), st), JSON.stringify(st)).toBe("not-needed");
    }
  });
  it("too large is judged only for a state that would be kept", () => {
    const big = old({ "1:height": result }); const raw = JSON.stringify(big) + " ".repeat(700_000);
    expect(legacyBackupDecision(raw, big)).toBe("too-large");
    expect(legacyBackupDecision("x".repeat(700_000), old({}))).toBe("not-needed");
  });
});

describe("the page (C1 and C2), driven with the page's own functions", () => {
  /** @type {ReturnType<typeof loadLegacy>} */ let L;
  /** @type {any} */ let ctx = {};
  const load = async (/** @type {FakeStorage} */ storage, /** @type {any} */ over = {}) => {
    const mods = await moduleGlobals();
    const entries = /** @type {any[]} */ ([]), toasts = /** @type {string[]} */ ([]), removed = /** @type {number[]} */ ([]);
    const state = { lang: "en", athletes: [{ id: 1, name: "Riya" }, { id: 2, name: "Aarav" }], results: { "1:height": { valid: true }, "2:height": { valid: true } }, selectedAthleteId: 1, session: null, sync: null };
    const VW = { picked: {}, toast: null };
    const g = { ...mods, createSaveWatch, __replace: ["toast"], t: tEn, localStorage: storage, state, VW, setTimeout: () => 0, clearTimeout: () => {}, Date: { now: () => 1000 },
      logEvent: (/** @type {string} */ level, /** @type {string} */ code, /** @type {any} */ data) => { entries.push({ level, code, data }); },
      toast: (/** @type {string} */ m) => { toasts.push(m); },
      VDB: { removeFor: async (/** @type {number} */ id) => { removed.push(id); }, ...(over.VDB || {}) },
      LEGACY_BACKUP_KEY, errText: (/** @type {any} */ e) => (e instanceof Error ? e.message : String(e)), ...over.globals };
    L = loadLegacy(g);
    ctx = { state, VW, entries, toasts, removed, storage };
    return L;
  };
  it("C1: removing an athlete deletes the whole copy, then the recordings, then the athlete", async () => {
    const s = new FakeStorage(); s.setItem(LEGACY_BACKUP_KEY, JSON.stringify({ athletes: [{ name: "Riya" }, { name: "Aarav" }] }));
    await load(s);
    await L.removeAthlete(1);
    expect(s.getItem(LEGACY_BACKUP_KEY)).toBeNull();
    expect([ctx.removed, ctx.state.athletes.map((/** @type {any} */ a) => a.id), Object.keys(ctx.state.results)]).toEqual([[1], [2], ["2:height"]]);
    expect(ctx.entries.map((/** @type {any} */ e) => e.code)).toContain("MIGRATE_BACKUP_DROPPED");
    expect(JSON.stringify(ctx.entries)).not.toMatch(/Riya|Aarav/);
  });
  it("C1: if the copy cannot be deleted, nothing is removed: the athlete, the results and the recordings stay, the toast is in both languages, the log has the failure", async () => {
    const s = new FakeStorage(); s.setItem(LEGACY_BACKUP_KEY, "{}"); s.failRemove = true;
    await load(s);
    await L.removeAthlete(1);
    expect([ctx.removed, ctx.state.athletes.length, Object.keys(ctx.state.results).length]).toEqual([[], 2, 2]);
    expect(s.getItem(LEGACY_BACKUP_KEY)).toBe("{}");
    expect(ctx.toasts).toHaveLength(1);
    expect(ctx.toasts[0]).toMatch(/nothing was removed/);
    expect(ctx.entries.map((/** @type {any} */ e) => e.code)).toEqual(["MIGRATE_BACKUP_DROP_FAILED"]);
  });
  it("C1: the toast has Hindi too (the page text is t(en, hi))", async () => {
    const mods = await moduleGlobals();
    const s = new FakeStorage(); s.setItem(LEGACY_BACKUP_KEY, "{}"); s.failRemove = true;
    await load(s, { globals: { t: (/** @type {string} */ _en, /** @type {string} */ hi) => hi } });
    await L.removeAthlete(1);
    expect(ctx.toasts[0]).toMatch(/[ऀ-ॿ]/);
    expect(mods).toBeTruthy();
  });
  it("C1: with no copy (a fresh install) removal works as before", async () => {
    const s = new FakeStorage();
    await load(s);
    await L.removeAthlete(2);
    expect([ctx.removed, ctx.state.athletes.map((/** @type {any} */ a) => a.id)]).toEqual([[2], [1]]);
    expect(ctx.entries).toEqual([]);
  });
  it("C2: persist() with a storage that throws QuotaExceeded does not throw, logs STATE_SAVE_FAILED once, and tells the user once, in both languages", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s);
    expect(() => { L.persist(); L.persist(); L.persist(); }).not.toThrow();
    expect(ctx.entries.filter((/** @type {any} */ e) => e.code === "STATE_SAVE_FAILED")).toHaveLength(1);
    expect(ctx.VW.toast).toMatch(/storage is full/);
  });
  it("C2: the storage-full message has Hindi", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s, { globals: { t: (/** @type {string} */ _en, /** @type {string} */ hi) => hi } });
    L.persist();
    expect(ctx.VW.toast).toMatch(/[ऀ-ॿ]/);
  });
  it("C2: persist() drops the copy and tries again; the state is saved and the user is not bothered", async () => {
    const s = new FakeStorage(400); s.setItem(LEGACY_BACKUP_KEY, "c".repeat(380));
    await load(s);
    L.persist();
    expect([s.getItem(LEGACY_BACKUP_KEY), s.getItem(STATE_KEY) !== null, ctx.VW.toast]).toEqual([null, true, null]);
    expect(ctx.entries.map((/** @type {any} */ e) => e.code)).toEqual(["MIGRATE_BACKUP_DROPPED"]);
  });
  it("C2: after a failure that is over, the next failure is told again", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s);
    L.persist(); s.failAll = false; L.persist(); ctx.VW.toast = null; s.failAll = true; L.persist();
    expect(ctx.entries.filter((/** @type {any} */ e) => e.code === "STATE_SAVE_FAILED")).toHaveLength(2);
    expect(ctx.VW.toast).toBeTruthy();
  });
});

describe("createSaveWatch", () => {
  it("logs once per run of failures, tells at most every SAVE_TELL_AGAIN_MS, and starts again after a save that worked", () => {
    const w = createSaveWatch();
    expect(w.note(false, 0)).toEqual({ log: true, tell: true });
    expect(w.note(false, 10)).toEqual({ log: false, tell: false });
    expect(w.note(false, SAVE_TELL_AGAIN_MS)).toEqual({ log: false, tell: true });
    expect(w.note(true, SAVE_TELL_AGAIN_MS + 1)).toEqual({ log: false, tell: false });
    expect(w.note(false, SAVE_TELL_AGAIN_MS + 2)).toEqual({ log: true, tell: true });
  });
});
