// Round 3 of structured-results (CTO conditions C1, C2 and T5): the copy of the old state (KI-009) is deleted with the athlete, never lets a save
// take the app down, and is written only when there is something to recover. Synthetic data and a fake storage only.
import { describe, it, expect } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "./helpers/legacy.js";
import { dropLegacyBackup, saveState, createSaveWatch } from "@src/storage/stateSave.js";
import { journalKey } from "@src/storage/attemptStore.js";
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

describe("the page (C1, C2 and the round-4 fixes), driven with the page's own functions", () => {
  /** @type {ReturnType<typeof loadLegacy>} */ let L;
  /** @type {any} */ let ctx = {};
  const load = async (/** @type {FakeStorage} */ storage, /** @type {any} */ over = {}) => {
    const mods = await moduleGlobals();
    const entries = /** @type {any[]} */ ([]), toasts = /** @type {string[]} */ ([]), removed = /** @type {number[]} */ ([]);
    const state = { lang: "en", route: "home", athletes: [{ id: 1, name: "Riya" }, { id: 2, name: "Aarav" }], results: { "1:height": { valid: true }, "2:height": { valid: true } }, selectedAthleteId: 1, session: null, sync: null };
    const VW = { picked: {}, toast: null, saveFailed: false };
    const g = { ...mods, createSaveWatch, IC: { info: "<svg></svg>" }, __replace: ["toast"], t: tEn, localStorage: storage, state, VW, setTimeout: () => 0, clearTimeout: () => {}, Date: { now: () => 1000 },
      logEvent: (/** @type {string} */ level, /** @type {string} */ code, /** @type {any} */ data) => { entries.push({ level, code, data }); },
      toast: (/** @type {string} */ m) => { toasts.push(m); },
      VDB: { removeFor: async (/** @type {number} */ id) => { removed.push(id); }, ...(over.VDB || {}) },
      LEGACY_BACKUP_KEY, errText: (/** @type {any} */ e) => (e instanceof Error ? e.message : String(e)), ...over.globals };
    L = loadLegacy(g);
    ctx = { state, VW, entries, toasts, removed, storage };
    return L;
  };
  const codes = () => ctx.entries.map((/** @type {any} */ e) => e.code);

  it("C1: removing an athlete deletes the whole copy, then the recordings, then the athlete", async () => {
    const s = new FakeStorage(); s.setItem(LEGACY_BACKUP_KEY, JSON.stringify({ athletes: [{ name: "Riya" }, { name: "Aarav" }] }));
    await load(s);
    await L.removeAthlete(1);
    expect(s.getItem(LEGACY_BACKUP_KEY)).toBeNull();
    expect([ctx.removed, ctx.state.athletes.map((/** @type {any} */ a) => a.id), Object.keys(ctx.state.results)]).toEqual([[1], [2], ["2:height"]]);
    expect(codes()).toContain("MIGRATE_BACKUP_DROPPED");
    expect(JSON.stringify(ctx.entries)).not.toMatch(/Riya|Aarav/);
    expect(ctx.toasts).toEqual(["Riya removed"]);
  });
  it("C1: if the copy cannot be deleted, nothing is removed: the athlete, the results and the recordings stay, the toast says so, the log has the failure", async () => {
    const s = new FakeStorage(); s.setItem(LEGACY_BACKUP_KEY, "{}"); s.failRemove = true;
    await load(s);
    await L.removeAthlete(1);
    expect([ctx.removed, ctx.state.athletes.length, Object.keys(ctx.state.results).length]).toEqual([[], 2, 2]);
    expect(s.getItem(LEGACY_BACKUP_KEY)).toBe("{}");
    expect(ctx.toasts).toEqual(["Could not delete the saved copy of the old data, so the athlete was not removed"]);
    expect(codes()).toEqual(["MIGRATE_BACKUP_DROP_FAILED"]);
  });
  it("C1: the refusal toast has Hindi", async () => {
    const s = new FakeStorage(); s.setItem(LEGACY_BACKUP_KEY, "{}"); s.failRemove = true;
    await load(s, { globals: { t: (/** @type {string} */ _en, /** @type {string} */ hi) => hi } });
    await L.removeAthlete(1);
    expect(ctx.toasts).toHaveLength(1);
    expect(ctx.toasts[0]).toMatch(/[ऀ-ॿ]/);
    expect(ctx.toasts[0]).not.toMatch(/[A-Za-z]/);
  });
  it("C1: with no copy (a fresh install) removal works as before", async () => {
    const s = new FakeStorage();
    await load(s);
    await L.removeAthlete(2);
    expect([ctx.removed, ctx.state.athletes.map((/** @type {any} */ a) => a.id), ctx.entries]).toEqual([[2], [1], []]);
  });
  it("m-R3-1: the copy is dropped but the recordings cannot be deleted: the athlete and results stay, one exact toast, the drop is logged", async () => {
    const s = new FakeStorage(); s.setItem(LEGACY_BACKUP_KEY, "{}");
    await load(s, { VDB: { removeFor: async () => { throw new Error("db locked"); } } });
    await L.removeAthlete(1);
    expect([ctx.state.athletes.length, Object.keys(ctx.state.results).length, s.getItem(LEGACY_BACKUP_KEY)]).toEqual([2, 2, null]);
    expect(ctx.toasts).toEqual(["Could not delete the recordings, so the athlete was not removed"]);
    expect(codes()).toEqual(["MIGRATE_BACKUP_DROPPED"]);
  });
  it("M-R3-3: if the save after the removal fails, the athlete is NOT reported as removed", async () => {
    const s = new FakeStorage(); s.setItem(LEGACY_BACKUP_KEY, "{}"); s.failAll = true;      // the copy can be deleted; every save fails
    await load(s);
    await L.removeAthlete(1);
    expect(ctx.toasts).toEqual(["Could not save the removal: the athlete is still stored on this phone"]);
    expect(ctx.toasts.join()).not.toMatch(/removed$/);
    expect(codes()).toContain("ATHLETE_REMOVAL_NOT_SAVED");
    expect(JSON.stringify(ctx.entries)).not.toMatch(/Riya|Aarav/);
  });
  it("M-R3-3: the failure message has Hindi", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s, { globals: { t: (/** @type {string} */ _en, /** @type {string} */ hi) => hi } });
    await L.removeAthlete(1);
    expect(ctx.toasts[0]).toMatch(/[ऀ-ॿ]/);
    expect(ctx.toasts[0]).not.toMatch(/[A-Za-z]/);
  });

  it("C2: persist() with a storage that throws QuotaExceeded does not throw, returns false, logs STATE_SAVE_FAILED once, and raises the flag", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s);
    let r = /** @type {any[]} */ ([]);
    expect(() => { r = [L.persist(), L.persist(), L.persist()]; }).not.toThrow();
    expect(r).toEqual([false, false, false]);
    expect(ctx.entries.filter((/** @type {any} */ e) => e.code === "STATE_SAVE_FAILED")).toHaveLength(1);
    expect(ctx.entries.find((/** @type {any} */ e) => e.code === "STATE_SAVE_FAILED").data.chars).toBe(JSON.stringify(ctx.state).length);
    expect([ctx.VW.saveFailed, ctx.VW.toast]).toEqual([true, null]);
  });
  it("M-R3-2: the flag goes down at the first good save, with no help from the test, and the next failure is logged again", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s);
    L.persist(); expect(ctx.VW.saveFailed).toBe(true);
    s.failAll = false;
    expect(L.persist()).toBe(true); expect(ctx.VW.saveFailed).toBe(false);
    s.failAll = true; L.persist();
    expect([ctx.VW.saveFailed, ctx.entries.filter((/** @type {any} */ e) => e.code === "STATE_SAVE_FAILED").length]).toEqual([true, 2]);
  });
  it("M-R3-2: the banner is bilingual, is empty when saving works, and is not built on the capture route but is there after it", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s);
    expect(L.saveBanner()).toBe("");
    ctx.state.route = "capture"; L.persist();                     // a save fails during a recording
    expect(ctx.VW.saveFailed).toBe(true);
    const page = (await import("node:fs")).readFileSync(new URL("../ios/iphone-pwa/index.html", import.meta.url), "utf8");
    const render = page.slice(page.indexOf("    function render() {"), page.indexOf("    // Removes an athlete and everything"));
    expect(render.indexOf("renderCapture(root); return;")).toBeGreaterThan(0);
    expect(render.indexOf("renderCapture(root); return;")).toBeLessThan(render.indexOf("saveBanner()"));      // the capture screen returns before the banner is built
    ctx.state.route = "home"; L.persist();                        // back on a normal screen the flag is still true and the banner is drawn
    expect(L.saveBanner()).toMatch(/role="status"/);
    expect(L.saveBanner()).toMatch(/storage is full/);
    s.failAll = false; L.persist();
    expect(L.saveBanner()).toBe("");
  });
  it("M-R3-2: the banner has Hindi", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s, { globals: { t: (/** @type {string} */ _en, /** @type {string} */ hi) => hi } });
    L.persist();
    expect(L.saveBanner().replace(/<[^>]*>/g, "")).toMatch(/^[ऀ-ॿ\s.:;,\-]+$/);
  });
  it("C2: persist() drops the copy and tries again; the state is saved and the flag stays down", async () => {
    const s = new FakeStorage(400); s.setItem(LEGACY_BACKUP_KEY, "c".repeat(380));
    await load(s);
    expect(L.persist()).toBe(true);
    expect([s.getItem(LEGACY_BACKUP_KEY), s.getItem(STATE_KEY) !== null, ctx.VW.saveFailed]).toEqual([null, true, false]);
    expect(codes()).toEqual(["MIGRATE_BACKUP_DROPPED"]);
  });

  /** A recording store with one journal entry, as the page keeps it. */
  const journalStore = () => {
    const m = new Map([[journalKey("rec1"), { key: "rec1", state: "stored" }]]);
    return { m, get: async (/** @type {string} */ k) => m.get(k), put: async (/** @type {string} */ k, /** @type {any} */ v) => { m.set(k, v); }, del: async (/** @type {string} */ k) => { m.delete(k); }, keys: async () => [] };
  };
  it("M-R3-1: a result whose save failed is never counted: commit rejects and the recording journal stays, so the video can be recovered", async () => {
    const s = new FakeStorage(); s.failAll = true;
    const store = journalStore();
    await load(s, { VDB: store });
    await expect(L.saveCountedResult("rec1", "1:height", { valid: true, value: 170 })).rejects.toMatchObject({ code: "STATE_NOT_SAVED" });
    expect(store.m.has(journalKey("rec1"))).toBe(true);
  });
  it("M-R3-1: when the save works the result is stored and the journal is closed", async () => {
    const s = new FakeStorage();
    const store = journalStore();
    await load(s, { VDB: store });
    await L.saveCountedResult("rec1", "1:height", { valid: true, value: 170 });
    expect([store.m.has(journalKey("rec1")), JSON.parse(s.getItem(STATE_KEY) || "{}").results["1:height"].value]).toEqual([false, 170]);
  });
  it("M-R3-1: the capture handler tells the assessor the attempt is not saved (in both languages) and logs RESULT_NOT_SAVED", async () => {
    const page = (await import("node:fs")).readFileSync(new URL("../ios/iphone-pwa/index.html", import.meta.url), "utf8");
    expect(page).toMatch(/e\.code === "STATE_NOT_SAVED"/);
    expect(page).toContain('logEvent("error", "RESULT_NOT_SAVED"');
    expect(page).toMatch(/if \(notSaved\) toast\(t\("This result could not be saved on this phone[^"]*", "[^"]*[ऀ-ॿ][^"]*"\)\);/);
  });
});

describe("createSaveWatch", () => {
  it("logs once per run of failures and starts again after a save that worked", () => {
    const w = createSaveWatch();
    expect([w.note(false), w.note(false), w.note(true), w.note(false)]).toEqual([{ log: true }, { log: false }, { log: false }, { log: true }]);
  });
});
