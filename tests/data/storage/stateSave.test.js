// Round 3 of structured-results (CTO conditions C1, C2 and T5): the copy of the old state (KI-009) is deleted with
// the athlete, never lets a save
// take the app down, and is written only when there is something to recover. Synthetic data and a fake storage only.
import { describe, it, expect } from "vitest";
import { codeOf, loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";
import { dropLegacyBackup, saveState, createSaveWatch } from "@src/storage/stateSave.js";
import { ICON } from "@src/ui/parts/kit.js";
import { resultRows } from "@src/report/pilotCsv.js";
import { journalKey } from "@src/storage/attemptStore.js";
import { legacyBackupDecision, LEGACY_BACKUP_KEY } from "@src/storage/migrate.js";
import { removalBlocked, queueAfterRemoval } from "@src/sync/removal.js";

const STATE_KEY = "sai_ios_state_v5";

/** A localStorage that holds at most `quota` characters in all and can be told to refuse a delete. */
class FakeStorage {
  /** @param {number} [quota] */
  constructor(quota = Infinity) {
    /** @type {Map<string, string>} */ this.m = new Map();
    this.quota = quota;
    this.failRemove = false;
    this.failAll = false;
  }
  /** @param {string} k */ getItem(k) {
    return this.m.has(k) ? /** @type {string} */ (this.m.get(k)) : null;
  }
  /** @param {string} k @param {string} v */
  setItem(k, v) {
    if (this.failAll) throw Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" });
    const others = [...this.m].filter(([key]) => key !== k).reduce((n, [, x]) => n + x.length, 0);
    if (others + v.length > this.quota)
      throw Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" });
    this.m.set(k, v);
  }
  /** @param {string} k */
  removeItem(k) {
    if (this.failRemove) throw new Error("storage is locked");
    this.m.delete(k);
  }
}
/**
 * @returns {{log: (level: string, code: string, data?: any) => void, entries: Array<{level: string, code: string,
 *   data: any}>}}
 */
const logger = () => {
  const entries = /** @type {any[]} */ ([]);
  return {
    entries,
    log: (level, code, data) => {
      entries.push({ level, code, data });
    },
  };
};

describe("dropLegacyBackup (C1)", () => {
  it("deletes the whole copy and says so in the log, without any personal data", () => {
    const s = new FakeStorage();
    s.setItem(LEGACY_BACKUP_KEY, JSON.stringify({ athletes: [{ name: "Riya" }] }));
    const l = logger();
    expect(dropLegacyBackup(s, LEGACY_BACKUP_KEY, l.log, "athlete_removed")).toEqual({ ok: true, existed: true });
    expect(s.getItem(LEGACY_BACKUP_KEY)).toBeNull();
    expect(l.entries).toEqual([{ level: "info", code: "MIGRATE_BACKUP_DROPPED", data: { why: "athlete_removed" } }]);
  });
  it("no copy is not a failure and is not logged", () => {
    const l = logger();
    expect(dropLegacyBackup(new FakeStorage(), LEGACY_BACKUP_KEY, l.log, "athlete_removed")).toEqual({
      ok: true,
      existed: false,
    });
    expect(l.entries).toEqual([]);
  });
  it("a delete that throws is a failure, logged with the message", () => {
    const s = new FakeStorage();
    s.setItem(LEGACY_BACKUP_KEY, "x");
    s.failRemove = true;
    const l = logger();
    expect(dropLegacyBackup(s, LEGACY_BACKUP_KEY, l.log, "athlete_removed").ok).toBe(false);
    expect(l.entries).toEqual([
      { level: "error", code: "MIGRATE_BACKUP_DROP_FAILED", data: { message: "storage is locked" } },
    ]);
  });
  it("a delete that returns but leaves the copy there is also a failure", () => {
    const s = new FakeStorage();
    s.setItem(LEGACY_BACKUP_KEY, "x");
    s.removeItem = () => {};
    expect(dropLegacyBackup(s, LEGACY_BACKUP_KEY, () => {}, "athlete_removed").ok).toBe(false);
  });
});

describe("saveState (C2)", () => {
  const save = (/** @type {FakeStorage} */ s, json = "{}") => {
    const l = logger();
    return { r: saveState(s, { stateKey: STATE_KEY, backupKey: LEGACY_BACKUP_KEY, json, log: l.log }), l };
  };
  it("a save that works is just a save", () => {
    const s = new FakeStorage();
    const { r, l } = save(s, '{"a":1}');
    expect([r.ok, r.droppedBackup, s.getItem(STATE_KEY), l.entries]).toEqual([true, false, '{"a":1}', []]);
  });
  it("a full storage: the copy is dropped, the save is tried once more and works", () => {
    const s = new FakeStorage(100);
    s.setItem(LEGACY_BACKUP_KEY, "c".repeat(90));
    const { r, l } = save(s, "s".repeat(60));
    expect([r.ok, r.droppedBackup, s.getItem(LEGACY_BACKUP_KEY), s.getItem(STATE_KEY)?.length]).toEqual([
      true,
      true,
      null,
      60,
    ]);
    expect(l.entries.map(e => e.code)).toEqual(["MIGRATE_BACKUP_DROPPED"]);
    expect(l.entries[0].data).toEqual({ why: "storage_full" });
  });
  it("still full after the copy is gone: no throw, ok false with the error, the copy is gone", () => {
    const s = new FakeStorage(10);
    s.setItem(LEGACY_BACKUP_KEY, "c");
    const { r } = save(s, "s".repeat(60));
    expect([r.ok, r.droppedBackup, s.getItem(LEGACY_BACKUP_KEY)]).toEqual([false, true, null]);
    expect(r.error).toMatch(/quota/);
  });
  it("full with no copy: no throw, no second try, ok false", () => {
    const s = new FakeStorage(10);
    const { r } = save(s, "s".repeat(60));
    expect([r.ok, r.droppedBackup]).toEqual([false, false]);
  });
  it("m-R4-2: a copy that cannot be deleted is not a reason to try again: nothing is written even though a second write would have worked", () => {
    const s = new FakeStorage();
    s.setItem(LEGACY_BACKUP_KEY, "c");
    s.failRemove = true;
    let tries = 0;
    const set = s.setItem.bind(s);
    s.setItem = (/** @type {string} */ k, /** @type {string} */ v) => {
      if (k === STATE_KEY && tries++ === 0)
        throw Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" });
      set(k, v);
    };
    const { r } = save(s, '{"a":1}');
    expect([r.ok, r.droppedBackup, tries, s.getItem(STATE_KEY)]).toEqual([false, false, 1, null]);
  });
  it("a copy that cannot be deleted: no throw, ok false", () => {
    const s = new FakeStorage(100);
    s.setItem(LEGACY_BACKUP_KEY, "c".repeat(90));
    s.failRemove = true;
    const { r, l } = save(s, "s".repeat(60));
    expect(r.ok).toBe(false);
    expect(l.entries.map(e => e.code)).toEqual(["MIGRATE_BACKUP_DROP_FAILED"]);
  });
});

describe("the copy is written only when the old state has results to migrate (T5)", () => {
  const result = {
    valid: true,
    value: 1,
    unit: "cm",
    confidence: "GREEN",
    method: "Assessor Protocol Entry",
    audit: [],
  };
  const old = (/** @type {any} */ results) => ({ lang: "en", athletes: [{ id: 1, name: "A" }], results });
  it("keep: at least one result of schema 1", () => {
    const st = old({ "1:height": result });
    expect(legacyBackupDecision(JSON.stringify(st), st)).toBe("keep");
  });
  it("not needed: no results, an empty results, no results key, or only results that are already structured", () => {
    for (const st of [
      old({}),
      { lang: "en", athletes: [{ id: 1, name: "A" }] },
      old({ "1:height": { ...result, reasons: [], method: null, audit: [] } }),
      old({ k: 5 }),
      old({ k: null }),
    ]) {
      expect(legacyBackupDecision(JSON.stringify(st), st), JSON.stringify(st)).toBe("not-needed");
    }
  });
  it("too large is judged only for a state that would be kept", () => {
    const big = old({ "1:height": result });
    const raw = JSON.stringify(big) + " ".repeat(700_000);
    expect(legacyBackupDecision(raw, big)).toBe("too-large");
    expect(legacyBackupDecision("x".repeat(700_000), old({}))).toBe("not-needed");
  });
});

const removalBlockedEn = () => {
  const b = removalBlocked({ syncing: true });
  return b.blocked ? b.en : "";
};

describe("the page (C1, C2 and the round-4 fixes), driven with the page's own functions", () => {
  /** @type {ReturnType<typeof loadLegacy>} */ let L;
  /** @type {any} */ let ctx = {};
  const load = async (/** @type {FakeStorage} */ storage, /** @type {any} */ over = {}) => {
    const mods = await moduleGlobals();
    const navs = /** @type {string[]} */ ([]),
      entries = /** @type {any[]} */ ([]),
      toasts = /** @type {string[]} */ ([]),
      removed = /** @type {number[]} */ ([]);
    const state = {
      lang: "en",
      route: "home",
      athletes: [
        { id: 1, name: "Riya" },
        { id: 2, name: "Aarav" },
      ],
      results: { "1:height": { valid: true }, "2:height": { valid: true } },
      selectedAthleteId: 1,
      session: null,
      sync: null,
    };
    const VW = { picked: {}, toast: null, saveFailed: false };
    const g = {
      ...mods,
      createSaveWatch,
      removalBlocked,
      queueAfterRemoval,
      IC: { info: "<svg></svg>" },
      __replace: ["toast", "nav"],
      recoverRecordings: mods.recover,
      minSeconds: () => 10,
      nav: (/** @type {string} */ route) => {
        navs.push(route);
      },
      t: tEn,
      localStorage: storage,
      state,
      VW,
      setTimeout: () => 0,
      clearTimeout: () => {},
      Date: { now: () => 1000 },
      logEvent: (/** @type {string} */ level, /** @type {string} */ code, /** @type {any} */ data) => {
        entries.push({ level, code, data });
      },
      toast: (/** @type {string} */ m) => {
        toasts.push(m);
      },
      VDB: {
        removeFor: async (/** @type {number} */ id) => {
          removed.push(id);
        },
        ...(over.VDB || {}),
      },
      LEGACY_BACKUP_KEY,
      ICON,
      errText: (/** @type {any} */ e) => (e instanceof Error ? e.message : String(e)),
      ...over.globals,
    };
    L = loadLegacy(g);
    ctx = { state, VW, entries, toasts, removed, storage, navs };
    return L;
  };
  const codes = () => ctx.entries.map((/** @type {any} */ e) => e.code);

  it("senior MAJOR-1: while a sync run is in progress nothing is removed, the toast says why in the language chosen, and the log has the code; once it ends the removal works", async () => {
    const s = new FakeStorage();
    s.setItem(LEGACY_BACKUP_KEY, JSON.stringify({ athletes: [{ name: "Riya" }] }));
    await load(s);
    ctx.VW.syncing = true;
    await L.removeAthlete(1);
    expect([
      ctx.removed,
      ctx.state.athletes.map((/** @type {any} */ a) => a.id),
      s.getItem(LEGACY_BACKUP_KEY) !== null,
    ]).toEqual([[], [1, 2], true]);
    expect(ctx.toasts).toEqual([removalBlockedEn()]);
    expect(codes()).toContain("REMOVE_WHILE_SYNCING");
    ctx.VW.syncing = false;
    await L.removeAthlete(1);
    expect(ctx.state.athletes.map((/** @type {any} */ a) => a.id)).toEqual([2]);
  });
  it("C1: removing an athlete deletes the whole copy, then the recordings, then the athlete", async () => {
    const s = new FakeStorage();
    s.setItem(LEGACY_BACKUP_KEY, JSON.stringify({ athletes: [{ name: "Riya" }, { name: "Aarav" }] }));
    await load(s);
    await L.removeAthlete(1);
    expect(s.getItem(LEGACY_BACKUP_KEY)).toBeNull();
    expect([
      ctx.removed,
      ctx.state.athletes.map((/** @type {any} */ a) => a.id),
      Object.keys(ctx.state.results),
    ]).toEqual([[1], [2], ["2:height"]]);
    expect(codes()).toContain("MIGRATE_BACKUP_DROPPED");
    expect(JSON.stringify(ctx.entries)).not.toMatch(/Riya|Aarav/);
    expect(ctx.toasts).toEqual(["Riya removed"]);
  });
  it("C1: if the copy cannot be deleted, nothing is removed: the athlete, the results and the recordings stay, the toast says so, the log has the failure", async () => {
    const s = new FakeStorage();
    s.setItem(LEGACY_BACKUP_KEY, "{}");
    s.failRemove = true;
    await load(s);
    await L.removeAthlete(1);
    expect([ctx.removed, ctx.state.athletes.length, Object.keys(ctx.state.results).length]).toEqual([[], 2, 2]);
    expect(s.getItem(LEGACY_BACKUP_KEY)).toBe("{}");
    expect(ctx.toasts).toEqual(["Could not delete the saved copy of the old data, so the athlete was not removed"]);
    expect(codes()).toEqual(["MIGRATE_BACKUP_DROP_FAILED"]);
  });
  it("C1: the refusal toast has Hindi", async () => {
    const s = new FakeStorage();
    s.setItem(LEGACY_BACKUP_KEY, "{}");
    s.failRemove = true;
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
    const s = new FakeStorage();
    s.setItem(LEGACY_BACKUP_KEY, "{}");
    await load(s, {
      VDB: {
        removeFor: async () => {
          throw new Error("db locked");
        },
      },
    });
    await L.removeAthlete(1);
    expect([ctx.state.athletes.length, Object.keys(ctx.state.results).length, s.getItem(LEGACY_BACKUP_KEY)]).toEqual([
      2,
      2,
      null,
    ]);
    expect(ctx.toasts).toEqual(["Could not delete the recordings, so the athlete was not removed"]);
    expect(codes()).toEqual(["MIGRATE_BACKUP_DROPPED"]);
  });
  it("M-R3-3: if the save after the removal fails, the athlete is NOT reported as removed", async () => {
    const s = new FakeStorage();
    s.setItem(LEGACY_BACKUP_KEY, "{}");
    s.failAll = true; // the copy can be deleted; every save fails
    await load(s);
    await L.removeAthlete(1);
    expect(ctx.toasts).toEqual(["Could not save the removal: the athlete may still be stored on this phone"]);
    expect(ctx.toasts.join()).not.toMatch(/removed$/);
    expect(codes()).toContain("ATHLETE_REMOVAL_NOT_SAVED");
    expect(JSON.stringify(ctx.entries)).not.toMatch(/Riya|Aarav/);
  });
  it("M-R3-3: the failure message has Hindi", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    await load(s, { globals: { t: (/** @type {string} */ _en, /** @type {string} */ hi) => hi } });
    await L.removeAthlete(1);
    expect(ctx.toasts[0]).toMatch(/[ऀ-ॿ]/);
    expect(ctx.toasts[0]).not.toMatch(/[A-Za-z]/);
  });

  it("C2: persist() with a storage that throws QuotaExceeded does not throw, returns false, logs STATE_SAVE_FAILED once, and raises the flag", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    await load(s);
    let r = /** @type {any[]} */ ([]);
    expect(() => {
      r = [L.persist(), L.persist(), L.persist()];
    }).not.toThrow();
    expect(r).toEqual([false, false, false]);
    expect(ctx.entries.filter((/** @type {any} */ e) => e.code === "STATE_SAVE_FAILED")).toHaveLength(1);
    expect(ctx.entries.find((/** @type {any} */ e) => e.code === "STATE_SAVE_FAILED").data.chars).toBe(
      JSON.stringify(ctx.state).length,
    );
    expect([ctx.VW.saveFailed, ctx.VW.toast]).toEqual([true, null]);
  });
  it("M-R3-2: the flag goes down at the first good save, with no help from the test, and the next failure is logged again", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    await load(s);
    L.persist();
    expect(ctx.VW.saveFailed).toBe(true);
    s.failAll = false;
    expect(L.persist()).toBe(true);
    expect(ctx.VW.saveFailed).toBe(false);
    s.failAll = true;
    ctx.state.lastTouched = 1;
    L.persist(); // something changed, so there is something to write (an unchanged state is not written, see "persist() skips")
    expect([
      ctx.VW.saveFailed,
      ctx.entries.filter((/** @type {any} */ e) => e.code === "STATE_SAVE_FAILED").length,
    ]).toEqual([true, 2]);
  });
  it("persist() skips a write when the state is the same as the last good save and storage still holds it, and writes again when it changed, when storage was emptied, or after a failed save", async () => {
    const s = new FakeStorage();
    await load(s);
    expect(L.persist()).toBe(true);
    s.setItem(STATE_KEY, "written by someone else");
    expect(L.persist()).toBe(true);
    expect(s.getItem(STATE_KEY)).toBe("written by someone else"); // unchanged: left alone
    ctx.state.lastTouched = 2;
    expect(L.persist()).toBe(true);
    expect(s.getItem(STATE_KEY)).toContain('"lastTouched":2'); // changed: written
    s.removeItem(STATE_KEY);
    expect(L.persist()).toBe(true);
    expect(s.getItem(STATE_KEY)).toContain('"lastTouched":2'); // storage emptied: written back
    s.failAll = true;
    ctx.state.lastTouched = 3;
    L.persist();
    expect(ctx.VW.saveFailed).toBe(true);
    s.failAll = false;
    expect(L.persist()).toBe(true);
    expect(s.getItem(STATE_KEY)).toContain('"lastTouched":3'); // a failed save is retried even though the text is the same as before
  });
  it("M-R3-2: the banner is bilingual, is empty when saving works, and is not built on the capture route but is there after it", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    await load(s);
    expect(L.saveBanner()).toBe("");
    ctx.state.route = "capture";
    L.persist(); // a save fails during a recording
    expect(ctx.VW.saveFailed).toBe(true);
    const render = codeOf("render");
    expect(render.indexOf("renderCapture(root); drawn(); return;")).toBeGreaterThan(0);
    expect(render.indexOf("renderCapture(root); drawn(); return;")).toBeLessThan(render.indexOf("saveBanner()")); // the capture screen returns before the banner is built
    ctx.state.route = "home";
    L.persist(); // back on a normal screen the flag is still true and the banner is drawn
    expect(L.saveBanner()).toMatch(/role="status"/);
    expect(L.saveBanner()).toMatch(/pointer-events:none/); // m-R4-1: the banner never takes a tap from the Back button under it
    expect(L.saveBanner()).toMatch(/storage is full/);
    s.failAll = false;
    L.persist();
    expect(L.saveBanner()).toBe("");
  });
  it("M-R3-2: the banner has Hindi", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    await load(s, { globals: { t: (/** @type {string} */ _en, /** @type {string} */ hi) => hi } });
    L.persist();
    expect(L.saveBanner().replace(/<[^>]*>/g, "")).toMatch(/^[ऀ-ॿ\s.:;,\-]+$/);
  });
  it("C2: persist() drops the copy and tries again; the state is saved and the flag stays down", async () => {
    const s = new FakeStorage(400);
    s.setItem(LEGACY_BACKUP_KEY, "c".repeat(380));
    await load(s);
    expect(L.persist()).toBe(true);
    expect([s.getItem(LEGACY_BACKUP_KEY), s.getItem(STATE_KEY) !== null, ctx.VW.saveFailed]).toEqual([
      null,
      true,
      false,
    ]);
    expect(codes()).toEqual(["MIGRATE_BACKUP_DROPPED"]);
  });

  /** A recording store with one journal entry, as the page keeps it. */
  const journalStore = () => {
    const m = new Map([[journalKey("rec1"), { key: "rec1", state: "stored" }]]);
    return {
      m,
      get: async (/** @type {string} */ k) => m.get(k),
      put: async (/** @type {string} */ k, /** @type {any} */ v) => {
        m.set(k, v);
      },
      del: async (/** @type {string} */ k) => {
        m.delete(k);
      },
      keys: async () => [],
    };
  };
  it("M-R3-1: a result whose save failed is never counted: commit rejects and the recording journal stays, so the video can be recovered", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    const store = journalStore();
    await load(s, { VDB: store });
    await expect(L.saveCountedResult("rec1", "1:height", { valid: true, value: 170 })).rejects.toMatchObject({
      code: "STATE_NOT_SAVED",
    });
    expect(store.m.has(journalKey("rec1"))).toBe(true);
  });
  it("M-R3-1: when the save works the result is stored and the journal is closed", async () => {
    const s = new FakeStorage();
    const store = journalStore();
    await load(s, { VDB: store });
    await L.saveCountedResult("rec1", "1:height", { valid: true, value: 170 });
    expect([
      store.m.has(journalKey("rec1")),
      JSON.parse(s.getItem(STATE_KEY) || "{}").results["1:height"].value,
    ]).toEqual([false, 170]);
  });
  it("M-R4-1: a failed save puts the state back as it was: a NEW key is not left in memory", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    await load(s, { VDB: journalStore() });
    const before = JSON.stringify(ctx.state.results);
    await expect(L.saveCountedResult("rec1", "1:sit_ups", { valid: true, value: 22 })).rejects.toMatchObject({
      code: "STATE_NOT_SAVED",
    });
    expect("1:sit_ups" in ctx.state.results).toBe(false);
    expect(JSON.stringify(ctx.state.results)).toBe(before);
  });
  it("M-R4-1: a failed save puts back the EARLIER attempt of a key that already had one (the same object)", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    await load(s, { VDB: journalStore() });
    const earlier = ctx.state.results["1:height"];
    await expect(
      L.saveCountedResult("rec1", "1:height", { valid: true, value: 999, attemptsHistory: [earlier, {}] }),
    ).rejects.toMatchObject({ code: "STATE_NOT_SAVED" });
    expect(ctx.state.results["1:height"]).toBe(earlier);
  });
  it("M-R4-1: a later good save writes no such result to the storage (the old code wrote it with nobody deciding)", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    await load(s, { VDB: journalStore() });
    await expect(L.saveCountedResult("rec1", "1:sit_ups", { valid: true, value: 22 })).rejects.toBeTruthy();
    s.failAll = false;
    expect(L.persist()).toBe(true);
    const onDisk = JSON.parse(s.getItem(STATE_KEY) || "{}");
    expect(Object.keys(onDisk.results).sort()).toEqual(["1:height", "2:height"]);
    expect(JSON.stringify(onDisk)).not.toContain('"value":22');
  });
  it("M-R4-1: the unsaved result is not in what the CSV, the report and the sync read (state.results)", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    await load(s, { VDB: journalStore() });
    const rows = () =>
      resultRows({
        permitted: () => 99,
        athletes: ctx.state.athletes,
        results: ctx.state.results,
        cellKey: (/** @type {any} */ a, /** @type {any} */ k) => `${a}:${k}`,
        testKeys: ["height", "sit_ups"],
        sessionDate: "2026-12-05",
        profileId: "KHOJ_2026",
        build: "b",
      });
    const before = rows().length;
    await expect(
      L.saveCountedResult("rec1", "1:sit_ups", {
        valid: true,
        value: 22.5,
        unit: "reps",
        confidence: "GREEN",
        reasons: [],
        method: null,
        audit: [],
      }),
    ).rejects.toBeTruthy();
    expect(rows()).toHaveLength(before);
    expect(JSON.stringify(rows())).not.toContain("22.5");
  });
  it("M-R4-1: countAttempt says not saved, logs RESULT_NOT_SAVED, keeps the journal; with a working storage it says saved and logs nothing", async () => {
    const bad = new FakeStorage();
    bad.failAll = true;
    const store = journalStore();
    await load(bad, { VDB: store });
    expect(await L.countAttempt("rec1", "1:sit_ups", { valid: true })).toBe(true);
    expect([
      store.m.has(journalKey("rec1")),
      codes().includes("RESULT_NOT_SAVED"),
      "1:sit_ups" in ctx.state.results,
    ]).toEqual([true, true, false]);
    const good = new FakeStorage();
    const store2 = journalStore();
    await load(good, { VDB: store2 });
    expect(await L.countAttempt("rec1", "1:sit_ups", { valid: true })).toBe(false);
    expect([
      store2.m.has(journalKey("rec1")),
      codes().includes("RESULT_NOT_SAVED"),
      "1:sit_ups" in ctx.state.results,
    ]).toEqual([false, false, true]);
  });
  it("M-R4-1: when the result was not saved the app goes to the cell screen with the message, never to the saved screen; saved results go to the saved screen", async () => {
    await load(new FakeStorage());
    L.showCounted(true, true, "sit_ups");
    expect(ctx.navs).toEqual(["cell"]);
    expect(ctx.toasts).toHaveLength(1);
    expect(ctx.toasts[0]).toMatch(/could not be saved on this phone/);
    ctx.navs.length = 0;
    ctx.toasts.length = 0;
    L.showCounted(false, false, "sit_ups");
    expect([ctx.navs, ctx.toasts]).toEqual([["saved"], []]);
    L.showCounted(false, true, "sit_ups");
    expect([ctx.navs, ctx.toasts.length]).toEqual([["saved", "saved"], 1]);
    expect(ctx.toasts[0]).toMatch(/Short clip/);
  });
  it("M-R4-1: the not-saved message has Hindi", async () => {
    await load(new FakeStorage(), { globals: { t: (/** @type {string} */ _en, /** @type {string} */ hi) => hi } });
    L.showCounted(true, false, "sit_ups");
    expect(ctx.toasts[0]).toMatch(/[ऀ-ॿ]/);
  });

  it("M-R5-1 (second layer): finishRecording counts the attempt with `await countAttempt(...)` and takes the screen from `showCounted(notSaved, shortClip, test.key)`, and never goes to the saved screen itself", async () => {
    const body = codeOf("finishRecording") + codeOf("scoreAndSave") + codeOf("countAndShow");
    expect(body).toContain("const notSaved = await countAttempt(recKey, key,");
    expect(body).toContain("showCounted(notSaved, shortClip, test.key);");
    expect(body).not.toContain('nav("saved"');
  });

  it("m-R5-1: a manual entry whose save failed is put back as it was (new key and earlier entry), is not reported as saved, and says so in both languages", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    await load(s);
    const earlier = ctx.state.results["1:height"];
    expect(L.storeManualEntry("1:sit_ups", { valid: true, value: 22.5 })).toBe(false);
    expect("1:sit_ups" in ctx.state.results).toBe(false);
    expect(L.storeManualEntry("1:height", { valid: true, value: 171 })).toBe(false);
    expect(ctx.state.results["1:height"]).toBe(earlier);
    expect(ctx.toasts).toHaveLength(2);
    expect(ctx.toasts[0]).toMatch(/could not be saved on this phone/);
    s.failAll = false;
    expect(L.persist()).toBe(true);
    expect(JSON.stringify(JSON.parse(s.getItem(STATE_KEY) || "{}").results)).not.toContain("22.5");
  });
  it("m-R5-1: a manual entry that saves is kept and the function says so; the message has Hindi", async () => {
    const s = new FakeStorage();
    await load(s);
    expect(L.storeManualEntry("1:sit_ups", { valid: true, value: 22.5 })).toBe(true);
    expect([JSON.parse(s.getItem(STATE_KEY) || "{}").results["1:sit_ups"].value, ctx.toasts]).toEqual([22.5, []]);
    const bad = new FakeStorage();
    bad.failAll = true;
    await load(bad, { globals: { t: (/** @type {string} */ _en, /** @type {string} */ hi) => hi } });
    L.storeManualEntry("1:sit_ups", { valid: true });
    expect(ctx.toasts[0]).toMatch(/[ऀ-ॿ]/);
  });
  it("m-R5-1: saveManual goes through storeManualEntry and writes state.results nowhere else", async () => {
    const body = codeOf("saveManual");
    expect(body).toMatch(/if \(!storeManualEntry\(key, cellResult\(te\.key, ap\.history, nAtt\)\)\) return;/);
    expect(body).not.toMatch(/state\.results\[key\]\s*=/);
  });

  /**
   * A recording store holding one finished video and its journal, never counted: what start-up recovery finds
   * after a kill.
   */
  const recoverableStore = () => {
    const m = new Map(
      /** @type {Array<[string, any]>} */ ([
        ["rec1", { blob: null, mime: "video/mp4", sizeBytes: 10, athleteId: 1, testKey: "sit_ups", attemptNo: 1 }],
        [
          journalKey("rec1"),
          {
            key: "rec1",
            state: "stored",
            athleteId: 1,
            testKey: "sit_ups",
            attemptNo: 1,
            mime: "video/mp4",
            sizeBytes: 10,
          },
        ],
      ]),
    );
    return {
      m,
      get: async (/** @type {string} */ k) => m.get(k),
      put: async (/** @type {string} */ k, /** @type {any} */ v) => {
        m.set(k, v);
      },
      del: async (/** @type {string} */ k) => {
        m.delete(k);
      },
      keys: async (/** @type {string} */ prefix) => [...m.keys()].filter(k => k.startsWith(prefix)),
    };
  };
  it("m-R4-3: start-up recovery whose save fails keeps the journal, logs RECOVERY_NOT_SAVED and does not say the recording was recovered", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    const store = recoverableStore();
    await load(s, { VDB: store });
    await L.recoverUnfinishedRecordings();
    expect(store.m.has(journalKey("rec1"))).toBe(true);
    expect(codes()).toContain("RECOVERY_NOT_SAVED");
    expect(codes()).not.toContain("RECORDINGS_RECOVERED");
    expect(ctx.toasts).toEqual([]);
  });
  it("m-R4-3: when the save works the journal is closed, the attempt is listed as not counted and the assessor is told", async () => {
    const s = new FakeStorage();
    const store = recoverableStore();
    await load(s, { VDB: store });
    await L.recoverUnfinishedRecordings();
    expect(store.m.has(journalKey("rec1"))).toBe(false);
    expect(codes()).toContain("RECORDINGS_RECOVERED");
    expect(ctx.toasts).toHaveLength(1);
    expect(JSON.parse(s.getItem(STATE_KEY) || "{}").recoveredRecordings.map((/** @type {any} */ r) => r.key)).toEqual([
      "rec1",
    ]);
  });
});

describe("createSaveWatch", () => {
  it("logs once per run of failures and starts again after a save that worked", () => {
    const w = createSaveWatch();
    expect([w.note(false), w.note(false), w.note(true), w.note(false)]).toEqual([
      { log: true },
      { log: false },
      { log: false },
      { log: true },
    ]);
  });
});
