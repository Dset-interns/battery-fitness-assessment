// 500 athletes on the phone, no data loss on a crash, withdrawal that cannot be undone by a crash.
import assert from "node:assert/strict";
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  StateStore,
  splitState,
  joinState,
  migrateLegacy,
  athleteKey,
  META_KEY,
  MAX_ATHLETE_RECORD_CHARS,
} from "../../../planned/stateStore.js";

/** @returns {import("@src/storage/attemptStore.js").KeyValueStore & {map: Map<string, any>}} */
function mem() {
  const map = new Map();
  return {
    map,
    put: async (k, v) => {
      map.set(k, structuredClone(v));
    },
    get: async k => structuredClone(map.get(k)),
    del: async k => {
      map.delete(k);
    },
    keys: async p => [...map.keys()].filter(k => k.startsWith(p)),
  };
}
class Killed extends Error {}
/** @param {ReturnType<typeof mem>} inner @param {number} n the operation (1-based) that "kills the process" */
function killable(inner, n) {
  let c = 0;
  const gate = () => {
    if (++c === n) throw new Killed("killed");
  };
  return {
    map: inner.map,
    ops: () => c,
    put: async (/** @type {string} */ k, /** @type {any} */ v) => {
      gate();
      return inner.put(k, v);
    },
    get: async (/** @type {string} */ k) => {
      gate();
      return inner.get(k);
    },
    del: async (/** @type {string} */ k) => {
      gate();
      return inner.del(k);
    },
    keys: async (/** @type {string} */ p) => {
      gate();
      return inner.keys(p);
    },
  };
}

const TESTS = [
  "height",
  "weight",
  "sit_and_reach",
  "vertical_jump",
  "broad_jump",
  "medicine_ball_throw",
  "sprint_30m",
  "shuttle_run",
  "sit_ups",
  "endurance_run",
];
/** A realistic result: three attempts, an audit line per rep, structured reasons. */
const result = (/** @type {number} */ n, /** @type {string} */ t) => {
  const att = (/** @type {number} */ i) => ({
    valid: true,
    value: 20 + i + (n % 7),
    unit: "reps",
    confidence: "AMBER",
    method: { code: "REP_COUNT", params: { n: 22 } },
    reasons: [{ code: "FRAME_RATE_LOW", params: { fps: 28 } }],
    audit: Array.from({ length: 22 }, (_, k) => ({ code: "REP_OK", params: { rep: k + 1, knee: 78 }, valid: true })),
    video: { key: `v:${n}:${t}:${i}:abc123`, mime: "video/mp4", durationSec: 45, sizeBytes: 9_000_000, savedAt: 1e12 },
    declaration: {
      signed: true,
      canonical: "x".repeat(700),
      signatureDer: "y".repeat(96),
      publicKeyRaw: "z".repeat(88),
      videoSha256: "a".repeat(64),
    },
    meta: { fps: 30, frames: 1350, tier: "high" },
  });
  const attemptsHistory = [att(1), att(2), att(3)];
  return { ...attemptsHistory[2], attemptsHistory };
};
/** @param {number} n */
function bigState(n) {
  const athletes = Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    name: `Athlete Number ${i + 1}`,
    age: 12 + (i % 8),
    gender: i % 2 ? "F" : "M",
    school: "A Fairly Long School Name, Delhi",
    consent: { v: 2, at: 1e12, signer: "X", rel: "self", items: { assess: true } },
  }));
  /** @type {Record<string, any>} */ const results = {};
  for (const a of athletes) for (const t of TESTS) results[`${a.id}:${t}`] = result(a.id, t);
  return {
    lang: "en",
    route: "home",
    sequencing: "ATHLETE_WISE",
    session: { mode: "COACH", athleteIds: athletes.map(a => a.id) },
    calib: {},
    athletes,
    results,
  };
}

describe("500 athletes", () => {
  const state = bigState(500);
  it("is far more than one localStorage string can hold: the old way would have failed", () => {
    const chars = JSON.stringify(state).length;
    expect(chars).toBeGreaterThan(5_000_000); // localStorage's limit is about 5 million characters per origin
  });
  it("is held as one small record per athlete, each well under the record limit", () => {
    const { records } = splitState(state);
    expect(records.size).toBe(500);
    const biggest = Math.max(...[...records.values()].map(r => JSON.stringify(r).length));
    expect(biggest).toBeLessThan(MAX_ATHLETE_RECORD_CHARS / 2);
  });
  it("round-trips exactly through the store, in the same order", async () => {
    const kv = mem(),
      s = new StateStore(kv);
    expect((await s.flush(state)).ok).toBe(true);
    const back = await new StateStore(kv).load();
    // Vitest's own comparison needs seconds for 15,000 attempts
    assert.deepStrictEqual(back, state);
  });
  it("a change to one athlete writes one record (and the meta only if it changed)", async () => {
    const kv = mem(),
      s = new StateStore(kv);
    await s.flush(state);
    const next = structuredClone(state);
    next.results["7:height"].value = 171.5;
    expect((await s.flush(next)).wrote).toEqual([athleteKey(7)]);
    next.lang = "hi";
    expect((await s.flush(next)).wrote).toEqual([META_KEY]);
    expect((await s.flush(next)).wrote).toEqual([]); // nothing changed: nothing written
  });
  it(
    "the logic loads and writes within a budget (a loose bound: 300 ms to load, 300 ms for a one-athlete change; IndexedDB's own time is on top, measured on the phone)",
    { retry: 3 },
    async () => {
      const plain = new Map(); // no copying: this measures the splitting, joining and comparing, not the store emulation
      const kv = {
        map: plain,
        put: async (/** @type {string} */ k, /** @type {any} */ v) => {
          plain.set(k, v);
        },
        get: async (/** @type {string} */ k) => plain.get(k),
        del: async (/** @type {string} */ k) => {
          plain.delete(k);
        },
        keys: async (/** @type {string} */ p) => [...plain.keys()].filter(k => k.startsWith(p)),
      };
      const s = new StateStore(kv);
      await s.flush(state);
      // The smallest of five runs: a busy machine (other test runs or programs) slows some runs, rarely all five,
      // while a real slowdown of the logic slows every run. Five, not three: three still failed at about 330 ms under
      // heavy machine load (23 Dec) and passed when run alone.
      let load = Infinity,
        write = Infinity;
      for (let run = 0; run < 5; run++) {
        let t = performance.now();
        const back = await new StateStore(kv).load();
        load = Math.min(load, performance.now() - t);
        const was = /** @type {any} */ (back).results;
        const next = {
          .../** @type {any} */ (back),
          results: { ...was, "9:sit_ups": { ...was["9:sit_ups"], value: 31 + run } },
        };
        const s2 = new StateStore(kv);
        await s2.load();
        t = performance.now();
        await s2.flush(next);
        write = Math.min(write, performance.now() - t);
      }
      expect(load).toBeLessThan(300);
      expect(write).toBeLessThan(300);
    },
  );
});

describe("killed at every step of a write", () => {
  it("every athlete is whole afterwards, as before or as after, and the meta agrees (a change to three athletes and the language)", async () => {
    const before = bigState(12),
      after = structuredClone(before);
    for (const id of [2, 5, 9]) after.results[`${id}:height`].value = 190 + id;
    after.lang = "hi";
    after.athletes.push({
      id: 13,
      name: "New Person",
      age: 15,
      gender: "F",
      school: "",
      consent: /** @type {any} */ (null),
    });
    after.results["13:height"] = result(13, "height");
    const probe = mem();
    const s0 = new StateStore(probe);
    await s0.flush(before);
    const ps = killable(probe, Infinity);
    const s1 = new StateStore(ps);
    await s1.load();
    await s1.flush(after);
    const total = ps.ops();
    for (let k = 1; k <= total; k++) {
      const disk = mem();
      await new StateStore(disk).flush(before);
      const st = new StateStore(killable(disk, k));
      try {
        await st.load();
        await st.flush(after);
      } catch (e) {
        if (!(e instanceof Killed)) throw e;
      }
      const back = await new StateStore(disk).load();
      expect(back, `kill at ${k}`).not.toBeNull();
      for (const a of /** @type {any} */ (back).athletes) {
        const was = JSON.stringify([
          a,
          Object.fromEntries(
            Object.entries(/** @type {any} */ (before).results).filter(([key]) => key.startsWith(a.id + ":")),
          ),
        ]);
        const now = JSON.stringify([
          a,
          Object.fromEntries(
            Object.entries(/** @type {any} */ (after).results).filter(([key]) => key.startsWith(a.id + ":")),
          ),
        ]);
        const have = JSON.stringify([
          a,
          Object.fromEntries(
            Object.entries(/** @type {any} */ (back).results).filter(([key]) => key.startsWith(a.id + ":")),
          ),
        ]);
        expect([was, now], `athlete ${a.id} after a kill at ${k}`).toContain(have);
      }
      expect(/** @type {any} */ (back).athletes.length >= 12, `kill at ${k}`).toBe(true); // nobody lost
    }
  });
});

describe("withdrawal cannot be undone by a crash", () => {
  it("the tombstone is written before the record is deleted; killed anywhere, the athlete is gone at the next start", async () => {
    const before = bigState(6),
      after = structuredClone(before);
    after.athletes = after.athletes.filter(a => a.id !== 3);
    for (const t of TESTS) delete after.results[`3:${t}`];
    const probe = mem();
    await new StateStore(probe).flush(before);
    const ps = killable(probe, Infinity);
    const s1 = new StateStore(ps);
    await s1.load();
    await s1.flush(after, { withdrawn: [3] });
    const total = ps.ops();
    for (let k = 1; k <= total; k++) {
      const disk = mem();
      await new StateStore(disk).flush(before);
      const st = new StateStore(killable(disk, k));
      try {
        await st.load();
        await st.flush(after, { withdrawn: [3] });
      } catch (e) {
        if (!(e instanceof Killed)) throw e;
      }
      const meta = disk.map.get(META_KEY);
      const killedBeforeTombstone = !(meta?.tombstones ?? []).includes("3");
      const back = /** @type {any} */ (await new StateStore(disk).load());
      if (!killedBeforeTombstone) {
        expect(
          back.athletes.map((/** @type {any} */ a) => a.id),
          `kill at ${k}`,
        ).not.toContain(3); // once the tombstone is down, the athlete is never back
        expect([...disk.map.keys()], `kill at ${k}`).not.toContain(athleteKey(3));
      } else {
        expect(disk.map.has(athleteKey(3)), `kill at ${k}`).toBe(true); // before the tombstone nothing was deleted either
      }
    }
  });
  it("a tombstoned record found at the next start is deleted then, and its results with it", async () => {
    const kv = mem();
    const s = new StateStore(kv);
    await s.flush(bigState(4));
    kv.map.set(META_KEY, { ...kv.map.get(META_KEY), tombstones: ["2"] });
    const back = /** @type {any} */ (await new StateStore(kv).load());
    expect(back.athletes.map((/** @type {any} */ a) => a.id)).toEqual([1, 3, 4]);
    expect(Object.keys(back.results).some(k => k.startsWith("2:"))).toBe(false);
    expect(kv.map.has(athleteKey(2))).toBe(false);
  });
});

describe("loading what a kill left", () => {
  it("an athlete record with no entry in the meta's order (killed between the record and the meta) is still loaded, at the end", async () => {
    const kv = mem();
    await new StateStore(kv).flush(bigState(3));
    kv.map.set(athleteKey(9), { athlete: { id: 9, name: "Late" }, results: {} });
    expect(/** @type {any} */ (await new StateStore(kv).load()).athletes.map((/** @type {any} */ a) => a.id)).toEqual([
      1, 2, 3, 9,
    ]);
  });
  it("a damaged record (no athlete in it) is removed, not loaded", async () => {
    const kv = mem();
    await new StateStore(kv).flush(bigState(2));
    kv.map.set(athleteKey(5), { nothing: true });
    expect(/** @type {any} */ (await new StateStore(kv).load()).athletes).toHaveLength(2);
    expect(kv.map.has(athleteKey(5))).toBe(false);
  });
  it("an empty store gives null (a first run)", async () => {
    expect(await new StateStore(mem()).load()).toBeNull();
  });
  it("a result with no athlete is dropped on the way in, not stored as an orphan", () => {
    const { records } = splitState({ athletes: [{ id: 1 }], results: { "1:height": { v: 1 }, "99:height": { v: 2 } } });
    expect([...records.keys()]).toEqual([athleteKey(1)]);
    expect(Object.keys(records.get(athleteKey(1))?.results ?? {})).toEqual(["1:height"]);
  });
});

describe("a full store", () => {
  it("is reported, not thrown, and nothing in memory is changed", async () => {
    const kv = mem();
    const full = {
      ...kv,
      put: async () => {
        throw Object.assign(new Error("full"), { name: "QuotaExceededError" });
      },
    };
    const state = bigState(3),
      copy = structuredClone(state);
    const r = await new StateStore(full).flush(state);
    expect(r.ok).toBe(false);
    expect(state).toEqual(copy);
  });
  it("refuses a record that has grown absurdly (something is wrong), and says which athlete", async () => {
    const state = bigState(2);
    state.results["1:height"].attemptsHistory.push({ blob: "x".repeat(MAX_ATHLETE_RECORD_CHARS) });
    const r = await new StateStore(mem()).flush(state);
    expect(r.ok).toBe(false);
    expect(String(/** @type {any} */ (r).error.message)).toContain("athlete 1");
  });
});

describe("migration from the old single string", () => {
  it("splits it into the store and hands back the parsed state; the old string is not touched", async () => {
    const kv = mem(),
      state = bigState(5),
      legacy = JSON.stringify(state);
    const parsed = await migrateLegacy(new StateStore(kv), legacy);
    expect(parsed).toEqual(state);
    expect(await new StateStore(kv).load()).toEqual(state);
    expect(legacy).toBe(JSON.stringify(state));
  });
  it("gives null for nothing, for rubbish, and for JSON that is not a state", async () => {
    for (const bad of [null, "", "{", "[]", '{"athletes":1}', '{"athletes":[]}', "42"])
      expect(await migrateLegacy(new StateStore(mem()), bad), String(bad)).toBeNull();
  });
});

describe("property: whatever the state, split then join is the identity", () => {
  it("keeps every athlete and every result in order", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 30 }), fc.integer({ min: 0, max: 5 }), (n, k) => {
        const athletes = Array.from({ length: n }, (_, i) => ({ id: i + 1, name: "A" + i }));
        /** @type {Record<string, any>} */ const results = {};
        for (const a of athletes) for (let t = 0; t < k; t++) results[`${a.id}:t${t}`] = { v: a.id * 10 + t };
        const s = { lang: "en", athletes, results };
        const { meta, records } = splitState(s);
        return JSON.stringify(joinState(meta, records)) === JSON.stringify(s);
      }),
      { numRuns: 80 },
    );
  });
});
