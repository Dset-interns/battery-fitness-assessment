// The rules of one sync run that need a scripted uploader rather than a real server (the real-server cases are in
// runnerBackend.test.js).
import { describe, it, expect } from "vitest";
import { makePhone } from "../../helpers/syncWorld.js";

const HASH = "c".repeat(64);
const noNetwork = /** @type {any} */ (
  async () => {
    throw new Error("the network must not be used in this test");
  }
);

/**
 * A phone that has been sent already (so only the media phase runs) with one queued item per given file.
 * @param {Array<{key: string, kind?: "video"|"photo", athleteId?: string, bytes?: number}>} files
 */
function phoneWith(files) {
  const P = makePhone({ base: "http://x", fetchFn: noNetwork, bridge: null });
  P.uids = { 1: "uid-1", 2: "uid-2" };
  const done = new Set(); // what the server confirmed: the page marks such a video uploaded, and mediaItemsFor then no longer offers it
  P.deps = (
    orig =>
    (/** @type {any} */ over = {}) =>
      orig({
        changedAthletes: () => [],
        onUploaded: async (/** @type {any} */ item) => {
          done.add(item.key);
          return false;
        },
        mediaCandidates: () =>
          files
            .filter(f => !done.has(f.key))
            .map(f => ({
              kind: f.kind ?? "video",
              athleteId: f.athleteId ?? "1",
              testKey: f.kind === "photo" ? "weight" : "sit_ups",
              attemptNo: f.kind === "photo" ? 0 : 1,
              key: f.key,
              ...(f.kind === "photo" ? {} : { sha256: HASH, bytes: f.bytes ?? 10 }),
              signed: true,
            })),
        ...over,
      })
  )(P.deps.bind(P));
  for (const f of files)
    P.blobs.set(f.key, {
      blob: new Blob([new Uint8Array(f.bytes ?? 10)]),
      mime: f.kind === "photo" ? "image/jpeg" : "video/webm",
    });
  return P;
}
/** @param {Partial<{sha256: string, bytes: number}>} [copy] */
const confirm =
  (copy = {}) =>
  async (/** @type {any} */ job) => ({
    ok: true,
    status: 200,
    confirmed: true,
    serverCopy: { sha256: job.sha256, bytes: job.blob.size, ...copy },
  });

describe("freeing the phone's copy", () => {
  it("is allowed only when the server confirmed the same hash and size the signed declaration carries", async () => {
    const seen = /** @type {boolean[]} */ ([]);
    const P = phoneWith([{ key: "v1" }]);
    const r = await P.run({
      upload: confirm(),
      onUploaded: async (_i, o) => {
        seen.push(o.mayDeleteLocal);
        return false;
      },
    });
    expect(seen).toEqual([true]);
    expect(r).toMatchObject({ uploaded: 1, deletedLocal: 0 }); // allowed is not done: the page frees the copy only if the assessor chose that
  });
  it("is not allowed when the server's copy has another hash, and not when it has another size", async () => {
    for (const copy of [{ sha256: "d".repeat(64) }, { bytes: 11 }]) {
      const seen = /** @type {boolean[]} */ ([]);
      const P = phoneWith([{ key: "v1" }]);
      await P.run({
        upload: confirm(copy),
        onUploaded: async (_i, o) => {
          seen.push(o.mayDeleteLocal);
          return false;
        },
      });
      expect(seen, JSON.stringify(copy)).toEqual([false]);
    }
  });
  it("is never allowed for a photo, however well the server confirmed it", async () => {
    const seen = /** @type {boolean[]} */ ([]);
    const P = phoneWith([{ key: "p1", kind: "photo", bytes: 50 }]);
    await P.run({
      upload: confirm(),
      onUploaded: async (_i, o) => {
        seen.push(o.mayDeleteLocal);
        return false;
      },
    });
    expect(seen).toEqual([false]);
  });
  it("counts a local copy as freed only when the page says it freed it", async () => {
    const P = phoneWith([{ key: "v1" }, { key: "v2", athleteId: "2" }]);
    let n = 0;
    const r = await P.run({ upload: confirm(), onUploaded: async () => ++n === 1 }); // the page frees the first and fails to free the second
    expect(r).toMatchObject({ uploaded: 2, deletedLocal: 1 });
  });
});

describe("stopping", () => {
  it("between two files: the first is finished and confirmed, the second is left for the next run, and nothing is counted as a failure", async () => {
    const P = phoneWith([{ key: "v1" }, { key: "v2", athleteId: "2" }]);
    const r = await P.run({
      upload: async job => {
        const o = await confirm()(job);
        P.stop = true;
        return o;
      },
    });
    expect(r).toMatchObject({ outcome: "stopped", uploaded: 1 });
    expect(P.queue.map(i => [i.key, i.state, i.failures])).toEqual([["v2", "pending", 0]]);
    P.stop = false;
    expect(await P.run({ upload: confirm() })).toMatchObject({ outcome: "done", uploaded: 1 });
  });
  it("before anything is sent when the camera screen is already open", async () => {
    const P = phoneWith([{ key: "v1" }]);
    P.stop = true;
    const r = await P.run({
      upload: async () => {
        throw new Error("must not upload");
      },
    });
    expect(r).toMatchObject({ outcome: "stopped", uploaded: 0 });
  });
});

describe("what an item that cannot be sent turns into", () => {
  it("an athlete the server does not know yet waits (it is not an error and not lost)", async () => {
    const P = phoneWith([{ key: "v1" }]);
    P.uids = {};
    const r = await P.run({
      upload: async () => {
        throw new Error("must not upload");
      },
    });
    expect(r.outcome).toBe("partial");
    expect(P.queue[0]).toMatchObject({ state: "waiting", lastError: "the athlete has not been sent yet" });
  });
  it("an answer with the confirmation of other bytes is a failure that is not retried, and the phone keeps its copy", async () => {
    const P = phoneWith([{ key: "v1" }]);
    const r = await P.run({
      upload: async () => ({
        ok: false,
        status: 422,
        error: "the server's confirmation does not match the file that was sent",
      }),
    });
    expect(r.outcome).toBe("partial");
    expect(P.queue[0]).toMatchObject({ state: "failed" });
    expect(P.blobs.has("v1")).toBe(true);
  });
  it("a server that asks to wait (429 with Retry-After) is obeyed", async () => {
    const P = phoneWith([{ key: "v1" }]);
    await P.run({ upload: async () => ({ ok: false, status: 429, retryAfter: "120", error: "slow down" }) });
    expect(/** @type {number} */ (P.queue[0].notBefore) - P.clock.t).toBeGreaterThanOrEqual(120_000);
    expect(P.queue[0].state).toBe("waiting");
  });
});

describe("a server that is busy", () => {
  /**
   * A server that answers every request with the same status and, when given, a Retry-After.
   * @param {number} status
   * @param {string|null} retryAfter
   */
  const busy = (status, retryAfter) =>
    /** @type {any} */ (
      async () => ({
        ok: false,
        status,
        headers: { get: (/** @type {string} */ n) => (n.toLowerCase() === "retry-after" ? retryAfter : null) },
        text: async () => "busy",
        json: async () => ({}),
      })
    );

  it("asked for 2 minutes for the results: nothing is tried again before then, and the athlete stays unsent", async () => {
    const P = makePhone({ base: "http://x", fetchFn: busy(429, "120"), bridge: null });
    P.addAthlete("1");
    const r = await P.run();
    expect(r.outcome).toBe("partial");
    const item = P.queue.find(i => i.kind === "results");
    expect(item).toMatchObject({ state: "waiting", failures: 1 });
    expect(/** @type {number} */ (item.notBefore) - P.clock.t).toBeGreaterThanOrEqual(120_000);
    P.requests.length = 0;
    P.advance(60_000);
    await P.run();
    expect(P.requests).toEqual([]); // still inside the wait: nothing is sent
    P.advance(61_000);
    await P.run();
    expect(P.requests).toEqual(["POST /v1/sync"]); // after it: tried again
    expect(P.changed()).toHaveLength(1); // and still unsent, so it will be again
  });
  it("asked for 5 minutes for a withdrawal: the same", async () => {
    const P = makePhone({ base: "http://x", fetchFn: busy(503, "300"), bridge: null });
    P.queue = [
      { id: "withdrawal:1::", kind: "withdrawal", athleteId: "1", key: "uid-1", state: "pending", failures: 0 },
    ];
    await P.run();
    expect(/** @type {number} */ (P.queue[0].notBefore) - P.clock.t).toBeGreaterThanOrEqual(300_000);
    expect(P.queue[0]).toMatchObject({ state: "waiting", failures: 1 });
  });
  it("a server error with no Retry-After is retried with the ordinary backoff, not at once and not never", async () => {
    const P = makePhone({ base: "http://x", fetchFn: busy(500, null), bridge: null });
    P.addAthlete("1");
    await P.run();
    const item = P.queue.find(i => i.kind === "results");
    expect(item.state).toBe("waiting");
    expect(/** @type {number} */ (item.notBefore) - P.clock.t).toBeGreaterThan(0);
    expect(/** @type {number} */ (item.notBefore) - P.clock.t).toBeLessThanOrEqual(15 * 60_000);
  });
  it("a request the server will never accept (400) is parked as failed, not retried for ever", async () => {
    const P = makePhone({ base: "http://x", fetchFn: busy(400, null), bridge: null });
    P.addAthlete("1");
    await P.run();
    expect(P.queue.find(i => i.kind === "results")).toMatchObject({ state: "failed" });
  });
});

describe("the page changes the queue while a run is in progress (senior MAJOR-1)", () => {
  it("a withdrawal queued during an upload is still in the queue after the run, and the removed athlete's other items are gone and are not uploaded", async () => {
    const P = phoneWith([{ key: "v1" }, { key: "v2", athleteId: "2" }]);
    const uploaded = /** @type {string[]} */ ([]);
    let removed = false;
    const offered = P.deps().mediaCandidates;
    const r = await P.run({
      upload: async job => {
        uploaded.push(job.key);
        if (job.key === "v1") {
          // the assessor removes athlete 2 while athlete 1's video is on its way: the page drops athlete 2's items
          // and queues the withdrawal
          removed = true;
          const cur = P.deps().getQueue();
          P.deps().setQueue([
            ...cur.filter(i => String(i.athleteId) !== "2"),
            { id: "withdrawal:2", kind: "withdrawal", athleteId: "2", key: "uid-2", state: "pending", failures: 0 },
          ]);
        }
        return confirm()(job);
      },
      mediaCandidates: () => offered().filter(c => !(removed && String(c.athleteId) === "2")), // the page offers no media of a removed athlete
    });
    expect(uploaded).toEqual(["v1"]);
    expect(P.queue.map(i => i.id)).toEqual(["withdrawal:2"]);
    expect(r.outcome).toBe("partial"); // the withdrawal still waits for the next run
  });
  it("an item the page removed is not brought back by the outcome of the try that was in flight", async () => {
    const P = phoneWith([{ key: "v1" }]);
    await P.run({
      upload: async job => {
        P.deps().setQueue([]);
        return confirm()(job);
      },
      mediaCandidates: () => [],
    });
    expect(P.queue).toEqual([]);
  });
  it("a withdrawal added during the results request survives this run's own changes to the queue", async () => {
    const w = { id: "withdrawal:9", kind: "withdrawal", athleteId: "9", key: "uid-9", state: "pending", failures: 0 };
    const P = makePhone({
      base: "http://x",
      fetchFn: /** @type {any} */ (
        async (/** @type {string} */ url) => {
          if (url.endsWith("/v1/sync")) {
            P.queue = [...P.queue, w];
            return {
              ok: true,
              status: 200,
              headers: new Headers(),
              json: async () => ({
                accepted_athletes: 1,
                attempts_upserted: 0,
                athlete_uids: { 1: "uid-1" },
                rejected: [],
              }),
              text: async () => "",
            };
          }
          return { ok: true, status: 200, headers: new Headers(), json: async () => ({}), text: async () => "" };
        }
      ),
      bridge: null,
    });
    P.addAthlete("1");
    await P.run({ mediaCandidates: () => [] });
    expect(P.queue.map(i => i.id)).toContain("withdrawal:9");
  });
});

describe("an athlete the server rejected (senior MINOR-7)", () => {
  it("gets no fingerprint, so the next run sends it again; the accepted athlete is marked as sent", async () => {
    const answer = {
      accepted_athletes: 1,
      attempts_upserted: 0,
      athlete_uids: { 2: "uid-2" },
      rejected: [{ local_id: "1", reason: "consent incomplete" }],
    };
    const P = makePhone({
      base: "http://x",
      fetchFn: /** @type {any} */ (
        async () => ({ ok: true, status: 200, headers: new Headers(), json: async () => answer, text: async () => "" })
      ),
      bridge: null,
    });
    P.addAthlete("1");
    P.addAthlete("2");
    const r = await P.run({ mediaCandidates: () => [] });
    expect(r.rejected).toEqual([{ local_id: "1", reason: "consent incomplete" }]);
    expect(Object.keys(P.sent)).toEqual(["2"]);
    expect(P.changed().map(c => c.id)).toEqual(["1"]); // still to be sent
  });
  it("the batch effects carry the fingerprint of the refused athlete, so the page can remember it (R2-5)", async () => {
    const answer = {
      accepted_athletes: 1,
      attempts_upserted: 0,
      athlete_uids: { 2: "uid-2" },
      rejected: [{ local_id: "1", reason: "consent incomplete" }],
    };
    const P = makePhone({
      base: "http://x",
      fetchFn: /** @type {any} */ (
        async () => ({ ok: true, status: 200, headers: new Headers(), json: async () => answer, text: async () => "" })
      ),
      bridge: null,
    });
    P.addAthlete("1");
    P.addAthlete("2");
    /** @type {any} */ let seen = null;
    await P.run({
      mediaCandidates: () => [],
      onBatchSent: (/** @type {any} */ s) => {
        seen = s;
      },
    });
    expect(Object.keys(seen.refusedFps)).toEqual(["1"]);
    expect(Object.keys(seen.fps)).toEqual(["2"]);
  });
});

describe("a withdrawal that cannot reach the server (sync fix T1)", () => {
  /** @param {number|null} status */
  const answers = status =>
    /** @type {any} */ (
      async () => {
        if (status === null) throw new Error("Failed to fetch");
        return { ok: false, status, headers: { get: () => null }, text: async () => "no", json: async () => ({}) };
      }
    );
  const wd = () => [
    { id: "withdrawal:1::", kind: "withdrawal", athleteId: "1", key: "uid-1", state: "pending", failures: 0 },
  ];
  it("with no connection, the withdrawal waits run after run and is never parked, however many runs", async () => {
    const P = makePhone({ base: "http://x", fetchFn: answers(null), bridge: null });
    P.queue = wd();
    for (let i = 0; i < 40; i++) {
      await P.run();
      P.advance(16 * 60_000);
    }
    expect(P.queue).toHaveLength(1);
    expect(P.queue[0]).toMatchObject({ kind: "withdrawal", state: "waiting", failures: 0 });
  });
  it("a server that refuses it for good (422, then 401) keeps it in the queue, still waiting", async () => {
    for (const status of [422, 401]) {
      const P = makePhone({ base: "http://x", fetchFn: answers(status), bridge: null });
      P.queue = wd();
      for (let i = 0; i < 20; i++) {
        await P.run();
        P.advance(16 * 60_000);
      }
      expect(P.queue[0], String(status)).toMatchObject({ kind: "withdrawal", state: "waiting" });
    }
  });
  it("one that an earlier version parked as failed is tried again on the next run, and leaves the queue when the server confirms", async () => {
    const P = makePhone({
      base: "http://x",
      fetchFn: /** @type {any} */ (
        async () => ({
          ok: true,
          status: 200,
          headers: { get: () => null },
          text: async () => "",
          json: async () => ({}),
        })
      ),
      bridge: null,
    });
    P.queue = [{ ...wd()[0], state: "failed", failures: 12, lastError: "HTTP 422" }];
    const r = await P.run();
    expect(r.withdrawn).toBe(1);
    expect(P.queue).toEqual([]);
  });
  it("a video that cannot reach the server is not counted against the 12-try limit either", async () => {
    const P = phoneWith([{ key: "v1" }]);
    for (let i = 0; i < 30; i++) {
      await P.run({ upload: async () => ({ ok: false, status: null, error: "Failed to fetch" }) });
      P.advance(16 * 60_000);
    }
    expect(P.queue[0]).toMatchObject({ state: "waiting", failures: 0 });
  });
  it("an athlete the server never received has its video wait with an ordinary count: it is not 'no connection'", async () => {
    const P = phoneWith([{ key: "v1" }]);
    P.uids = {};
    for (let i = 0; i < 12; i++) {
      await P.run();
      P.advance(16 * 60_000);
    }
    expect(P.queue[0].state).toBe("failed");
  });
});
