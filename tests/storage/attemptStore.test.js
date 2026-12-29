// A recording must survive the app being killed at ANY moment, and a result must never be counted without its video.
// The process is "killed" by a store that throws on the k-th operation, for every k; then the app "restarts" and
// recovers.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  beginRecord,
  saveChunk,
  finalizeRecord,
  commitResult,
  recover,
  closeRecovered,
  StorageError,
  isQuotaError,
  journalKey,
  chunkKey,
} from "@src/storage/attemptStore.js";

/**
 * An in-memory store with the shape of the IndexedDB wrapper.
 * @returns {import("@src/storage/attemptStore.js").KeyValueStore & {map: Map<string, any>}}
 */
function memStore() {
  const map = new Map();
  return {
    map,
    put: async (k, v) => {
      map.set(k, v);
    },
    get: async k => map.get(k),
    del: async k => {
      map.delete(k);
    },
    keys: async p => [...map.keys()].filter(k => k.startsWith(p)),
  };
}
class Killed extends Error {}
/** The store code wraps what the store throws in a StorageError; a kill is a Killed either way. @param {unknown} e */
const wasKilled = e => e instanceof Killed || (e instanceof StorageError && e.cause instanceof Killed);
/**
 * Wraps a store so the nth operation (counting from 1) throws Killed instead of happening. n = Infinity never kills.
 * @param {ReturnType<typeof memStore>} inner @param {number} n
 * @returns {ReturnType<typeof memStore> & { ops: () => number }}
 */
function killable(inner, n) {
  let count = 0;
  const gate = () => {
    if (++count === n) throw new Killed("killed");
  };
  return {
    map: inner.map,
    ops: () => count,
    put: async (k, v) => {
      gate();
      return inner.put(k, v);
    },
    get: async k => {
      gate();
      return inner.get(k);
    },
    del: async k => {
      gate();
      return inner.del(k);
    },
    keys: async p => {
      gate();
      return inner.keys(p);
    },
  };
}
const META = { athleteId: 7, testKey: "sit_ups", attemptNo: 1, mime: "video/webm", startedAt: 1000 };
const KEY = "v:7:sit_ups:1:abc";
/** @param {number} n @param {number} size */
const piece = (n, size) => new Blob([new Uint8Array(size).fill(n + 1)]);
const PIECES = [piece(0, 100), piece(1, 120), piece(2, 90)];
const TOTAL = PIECES.reduce((a, p) => a + p.size, 0);

/**
 * The whole pipeline against a store; `state` stands for localStorage (the counted results).
 * @param {import("@src/storage/attemptStore.js").KeyValueStore} store @param {{ counted: Set<string> }} state @param
 * {{ beforeCommit?: () => void }} [opts]
 */
async function pipeline(store, state, opts = {}) {
  await beginRecord(store, KEY, META);
  let n = 0;
  for (const p of PIECES) {
    const r = await saveChunk(store, KEY, n++, p, META);
    if (!r.ok) throw r.error;
  }
  const video = await finalizeRecord(
    store,
    KEY,
    { blob: new Blob(PIECES, { type: META.mime }), durationSec: 12, decl: { ok: 1 } },
    META,
    () => 5000,
  );
  await commitResult(store, KEY, () => {
    if (opts.beforeCommit) opts.beforeCommit();
    state.counted.add(KEY);
  });
  return video;
}
/** @param {{ counted: Set<string> }} state */
const hasResult = state => (/** @type {string} */ key) => state.counted.has(key);

describe("the whole pipeline, no kill", () => {
  it("stores the video, counts the result, and leaves no journal and no pieces", async () => {
    const s = memStore(),
      state = { counted: new Set() };
    const v = await pipeline(s, state);
    expect(v).toEqual({ key: KEY, mime: "video/webm", durationSec: 12, sizeBytes: TOTAL, savedAt: 5000 });
    expect(s.map.get(KEY).blob.size).toBe(TOTAL);
    expect([...s.map.keys()]).toEqual([KEY]); // the video only: no journal, no pieces
    expect(state.counted.has(KEY)).toBe(true);
  });
  it("the video is in the store before the result is counted", async () => {
    const s = memStore(),
      state = { counted: new Set() };
    let sawVideo = false;
    await pipeline(s, state, {
      beforeCommit: () => {
        sawVideo = s.map.has(KEY) && s.map.get(KEY).blob.size === TOTAL;
      },
    });
    expect(sawVideo).toBe(true);
  });
});

describe("killed at every step", () => {
  // count the operations of a clean run, then kill before each one in turn
  it("never loses a stored piece, never counts a result without its video, and every recovered video is the bytes that were written", async () => {
    const probe = killable(memStore(), Infinity);
    await pipeline(probe, { counted: new Set() });
    const total = probe.ops();
    expect(total).toBeGreaterThan(8);
    for (let k = 1; k <= total + 1; k++) {
      const inner = memStore(),
        state = { counted: new Set() },
        written = [];
      const store = killable(inner, k);
      let killed = false;
      try {
        await pipeline(store, state);
      } catch (e) {
        if (!wasKilled(e)) throw e;
        killed = true;
      }
      // pieces that reached the store before the kill
      for (const key of [...inner.map.keys()].filter(x => x.startsWith("c:")).sort())
        written.push(inner.map.get(key).blob.size);
      const finalBefore = inner.map.has(KEY);
      // RESTART: a fresh store view over the same disk, recovery runs
      const result = await recover(inner, hasResult(state));
      // I1: a counted result always has its video
      if (state.counted.has(KEY)) expect(inner.map.get(KEY)?.blob.size, `kill at ${k}`).toBe(TOTAL);
      // I2: nothing stored is lost: if any piece or the video was on disk, a video of exactly those bytes is on disk
      // after recovery
      const pieceBytes = written.reduce((a, b) => a + b, 0);
      if (finalBefore) expect(inner.map.get(KEY).blob.size, `kill at ${k}`).toBe(TOTAL);
      else if (pieceBytes > 0) expect(inner.map.get(KEY)?.blob.size, `kill at ${k}`).toBe(pieceBytes);
      // I3: no pieces are left behind, and no journal is left in the "recording" state
      expect(
        [...inner.map.keys()].filter(x => x.startsWith("c:")),
        `kill at ${k}`,
      ).toEqual([]);
      for (const jk of [...inner.map.keys()].filter(x => x.startsWith("j:")))
        expect(inner.map.get(jk).state, `kill at ${k}`).not.toBe("recording");
      // I4: a recording that was recovered is reported, one that was counted is not
      if (killed && !state.counted.has(KEY) && (finalBefore || pieceBytes > 0))
        expect(
          result.recovered.map(r => r.key),
          `kill at ${k}`,
        ).toEqual([KEY]);
      if (state.counted.has(KEY)) expect(result.recovered, `kill at ${k}`).toEqual([]);
      // I5: recovering again, after the page has closed what it adopted, finds nothing more
      for (const r of result.recovered) await closeRecovered(inner, r.key);
      const again = await recover(inner, hasResult(state));
      expect(again.recovered, `kill at ${k} (second recovery)`).toEqual([]);
    }
  });
  it("a kill during recovery itself loses nothing and the next recovery finishes the job", async () => {
    const inner = memStore(),
      state = { counted: new Set() };
    await beginRecord(inner, KEY, META);
    for (let n = 0; n < PIECES.length; n++) await saveChunk(inner, KEY, n, PIECES[n], META); // killed during recording: three pieces on disk
    const probe = killable({ ...inner, map: new Map(inner.map) }, Infinity);
    await recover(probe, hasResult(state));
    const total = probe.ops();
    for (let k = 1; k <= total; k++) {
      const disk = memStore();
      for (const [a, b] of inner.map) disk.map.set(a, b);
      try {
        await recover(killable(disk, k), hasResult(state));
      } catch (e) {
        if (!wasKilled(e)) throw e;
      }
      const r = await recover(disk, hasResult(state));
      expect(disk.map.get(KEY)?.blob.size, `kill at ${k}`).toBe(TOTAL);
      expect(
        [...disk.map.keys()].filter(x => x.startsWith("c:")),
        `kill at ${k}`,
      ).toEqual([]);
      expect(r.recovered.length <= 1, `kill at ${k}`).toBe(true);
    }
  });
});

describe("storage full", () => {
  const quota = () => Object.assign(new Error("full"), { name: "QuotaExceededError" });
  it("is recognised as such, by name and by the old numeric code", () => {
    expect(isQuotaError(quota())).toBe(true);
    expect(isQuotaError({ code: 22 })).toBe(true);
    expect(isQuotaError(new Error("x"))).toBe(false);
    expect(isQuotaError(null)).toBe(false);
  });
  it("a full store when the whole video is written: STORE_FULL, nothing counted, the pieces kept so recovery can still join them", async () => {
    const inner = memStore(),
      state = { counted: new Set() };
    const store = {
      ...inner,
      put: async (/** @type {string} */ k, /** @type {any} */ v) => {
        if (k === KEY) throw quota();
        inner.map.set(k, v);
      },
    };
    await expect(pipeline(store, state)).rejects.toMatchObject({ code: "STORE_FULL" });
    expect(state.counted.size).toBe(0);
    expect([...inner.map.keys()].filter(k => k.startsWith("c:"))).toHaveLength(3);
    const r = await recover(inner, hasResult(state));
    expect(r.recovered).toMatchObject([{ key: KEY, from: "joined_pieces", sizeBytes: TOTAL }]);
  });
  it("a failed piece is reported, not thrown: the recording goes on and the whole video is still written", async () => {
    const inner = memStore();
    let first = true;
    const store = {
      ...inner,
      put: async (/** @type {string} */ k, /** @type {any} */ v) => {
        if (k.startsWith("c:") && first) {
          first = false;
          throw quota();
        }
        inner.map.set(k, v);
      },
    };
    await beginRecord(store, KEY, META);
    const r = await saveChunk(store, KEY, 0, PIECES[0], META);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toBeInstanceOf(StorageError);
    expect(!r.ok && r.error.code).toBe("STORE_FULL");
    expect((await saveChunk(store, KEY, 1, PIECES[1], META)).ok).toBe(true);
  });
  it("a store that cannot even begin refuses with STORE_FULL or STORE_FAILED", async () => {
    await expect(
      beginRecord(
        {
          ...memStore(),
          put: async () => {
            throw quota();
          },
        },
        KEY,
        META,
      ),
    ).rejects.toMatchObject({ code: "STORE_FULL" });
    await expect(
      beginRecord(
        {
          ...memStore(),
          put: async () => {
            throw new Error("disk");
          },
        },
        KEY,
        META,
      ),
    ).rejects.toMatchObject({ code: "STORE_FAILED" });
  });
});

describe("verification", () => {
  it("refuses an empty recording", async () => {
    await expect(
      finalizeRecord(memStore(), KEY, { blob: new Blob([]), durationSec: 1, decl: null }, META),
    ).rejects.toMatchObject({ code: "STORE_FAILED" });
  });
  it("refuses when the video read back is not the one written (a store that truncates)", async () => {
    const inner = memStore(),
      store = {
        ...inner,
        put: async (/** @type {string} */ k, /** @type {any} */ v) => {
          inner.map.set(k, k === KEY ? { ...v, blob: v.blob.slice(0, 10), sizeBytes: v.sizeBytes } : v);
        },
      };
    await expect(
      finalizeRecord(store, KEY, { blob: new Blob(PIECES), durationSec: 1, decl: null }, META),
    ).rejects.toMatchObject({ code: "STORE_VERIFY" });
  });
  it("refuses when nothing comes back", async () => {
    const inner = memStore(),
      store = { ...inner, put: async () => {}, get: async () => undefined };
    await expect(
      finalizeRecord(store, KEY, { blob: new Blob(PIECES), durationSec: 1, decl: null }, META),
    ).rejects.toMatchObject({ code: "STORE_VERIFY" });
  });
});

describe("recovery cases", () => {
  it("a journal with no piece and no video is removed and reported as empty (the kill came before anything was recorded)", async () => {
    const s = memStore();
    await beginRecord(s, KEY, META);
    expect(await recover(s, () => false)).toEqual({ recovered: [], cleaned: [], empty: [KEY] });
    expect(s.map.size).toBe(0);
  });
  it("a stored video whose result is already counted only has its journal cleaned", async () => {
    const s = memStore(),
      state = { counted: new Set([KEY]) };
    await beginRecord(s, KEY, META);
    await finalizeRecord(s, KEY, { blob: new Blob(PIECES), durationSec: 3, decl: null }, META);
    const r = await recover(s, hasResult(state));
    expect(r).toEqual({ recovered: [], cleaned: [KEY], empty: [] });
    expect([...s.map.keys()]).toEqual([KEY]);
  });
  it("a stored video with no counted result is reported with its size and kept", async () => {
    const s = memStore();
    await beginRecord(s, KEY, META);
    await finalizeRecord(s, KEY, { blob: new Blob(PIECES), durationSec: 3, decl: null }, META);
    const r = await recover(s, () => false);
    expect(r.recovered).toEqual([
      {
        key: KEY,
        athleteId: 7,
        testKey: "sit_ups",
        attemptNo: 1,
        mime: "video/webm",
        sizeBytes: TOTAL,
        durationSec: 3,
        from: "stored_video",
      },
    ]);
    expect(s.map.has(KEY)).toBe(true);
  });
  it("joins the pieces in order, whatever order the store lists them", async () => {
    const s = memStore();
    await beginRecord(s, KEY, META);
    for (const n of [2, 0, 1]) await saveChunk(s, KEY, n, PIECES[n], META);
    await recover(s, () => false);
    const bytes = new Uint8Array(await s.map.get(KEY).blob.arrayBuffer());
    expect([bytes[0], bytes[100], bytes[220]]).toEqual([1, 2, 3]);
  });
  it("ignores an empty piece and a damaged journal", async () => {
    const s = memStore();
    await beginRecord(s, KEY, META);
    await saveChunk(s, KEY, 0, new Blob([]), META);
    await saveChunk(s, KEY, 1, PIECES[1], META);
    s.map.set("j:broken", null);
    const r = await recover(s, () => false);
    expect(r.recovered[0].sizeBytes).toBe(PIECES[1].size);
    expect(s.map.has("j:broken")).toBe(false);
  });
  it("keys are ordered by piece number: ten pieces sort right", () => {
    expect([chunkKey("k", 2), chunkKey("k", 10)].sort()).toEqual([chunkKey("k", 2), chunkKey("k", 10)]);
    expect(journalKey("k")).toBe("j:k");
  });
});

describe("property: any number of pieces, killed after any of them, comes back whole", () => {
  it("joins exactly what was written", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.integer({ min: 1, max: 500 }), { minLength: 1, maxLength: 8 }), async sizes => {
        const s = memStore();
        await beginRecord(s, KEY, META);
        for (let i = 0; i < sizes.length; i++)
          await saveChunk(s, KEY, i, new Blob([new Uint8Array(sizes[i]).fill(i + 1)]), META);
        const r = await recover(s, () => false);
        return (
          r.recovered.length === 1 &&
          s.map.get(KEY).blob.size === sizes.reduce((a, b) => a + b, 0) &&
          r.recovered[0].from === "joined_pieces"
        );
      }),
      { numRuns: 60 },
    );
  });
});
