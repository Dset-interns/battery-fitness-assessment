// The waiting list of the sync: what is put in, what is due, and what an answer makes of it (src/sync/queue.js).
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import * as Q from "@src/sync/queue.js";
import { MAX_ATTEMPTS } from "@src/sync/backoff.js";

/** @returns {Parameters<typeof Q.enqueue>[1][number]} */
const vid = (n = 1, o = {}) => ({
  kind: "video",
  athleteId: 7,
  testKey: "sit_ups",
  attemptNo: n,
  key: `v:7:sit_ups:${n}:x`,
  sha256: "a".repeat(64),
  bytes: 1000,
  signed: true,
  ...o,
});
const NOW = 1_000_000;

describe("enqueue", () => {
  it("adds items as pending, once: adding the same thing again changes nothing", () => {
    const a = Q.enqueue([], [vid(1), vid(2)]);
    expect(a.added).toHaveLength(2);
    expect(a.queue.every(i => i.state === "pending" && i.failures === 0)).toBe(true);
    const b = Q.enqueue(a.queue, [vid(1), vid(3)]);
    expect(b.added).toEqual([Q.itemId({ kind: "video", athleteId: 7, testKey: "sit_ups", attemptNo: 3 })]);
    expect(b.queue).toHaveLength(3);
  });
  it("does not reset the state of an item that is already queued", () => {
    const a = Q.enqueue([], [vid(1)]).queue,
      b = Q.recordOutcome(a, a[0].id, { ok: false, status: 503 }, NOW, () => 1);
    expect(Q.enqueue(b, [vid(1)]).queue[0]).toMatchObject({ state: "waiting", failures: 1 });
  });
  it("never queues a video or a location file whose declaration is not signed, and says why", () => {
    for (const signed of [false, undefined]) {
      const r = Q.enqueue([], [vid(1, { signed }), vid(2, { kind: "sidecar", signed })]);
      expect(r.queue).toEqual([]);
      expect(r.refused.map(x => x.reason)).toEqual(["unsigned_declaration", "unsigned_declaration"]);
    }
  });
  it("results and consent do not need a signed declaration", () => {
    expect(
      Q.enqueue(
        [],
        [
          { kind: "results", athleteId: 7 },
          { kind: "consent", athleteId: 7 },
        ],
      ).queue,
    ).toHaveLength(2);
  });
});

describe("due", () => {
  it("gives nothing while offline, the oldest pending first, and respects the limit", () => {
    const q = Q.enqueue([], [vid(1), vid(2), vid(3)]).queue;
    expect(Q.due(q, NOW, false)).toEqual([]);
    expect(Q.due(q, NOW, true).map(i => i.attemptNo)).toEqual([1]);
    expect(Q.due(q, NOW, true, 2).map(i => i.attemptNo)).toEqual([1, 2]);
  });
  it("a waiting item is due only from its time; done and failed items never", () => {
    let q = Q.enqueue([], [vid(1), vid(2), vid(3)]).queue;
    q = Q.recordOutcome(q, q[0].id, { ok: false, status: 503 }, NOW, () => 1);
    q = Q.recordOutcome(q, q[1].id, { ok: true, status: 201 }, NOW);
    q = Q.recordOutcome(q, q[2].id, { ok: false, status: 422 }, NOW);
    expect(Q.due(q, NOW + 1000, true, 9)).toEqual([]);
    expect(Q.due(q, NOW + 3000, true, 9).map(i => i.attemptNo)).toEqual([1]);
  });
});

describe("recordOutcome", () => {
  it("honours Retry-After and marks a network failure as waiting for the network", () => {
    const q = Q.enqueue([], [vid(1), vid(2)]).queue;
    const a = Q.recordOutcome(q, q[0].id, { ok: false, status: 429, retryAfter: "120" }, NOW, () => 0);
    expect(a[0]).toMatchObject({ state: "waiting", notBefore: NOW + 120_000, waitingForNetwork: false });
    const b = Q.recordOutcome(q, q[1].id, { ok: false, status: null }, NOW, () => 1);
    expect(b[1]).toMatchObject({ state: "waiting", waitingForNetwork: true, lastError: "no connection" });
  });
  it("parks an item as failed after the maximum tries, and at once for a rejected request", () => {
    let q = Q.enqueue([], [vid(1)]).queue;
    for (let i = 0; i < MAX_ATTEMPTS; i++) q = Q.recordOutcome(q, q[0].id, { ok: false, status: 503 }, NOW, () => 0);
    expect(q[0].state).toBe("failed");
    expect(
      Q.recordOutcome(
        Q.enqueue([], [vid(2)]).queue,
        Q.itemId({ kind: "video", athleteId: 7, testKey: "sit_ups", attemptNo: 2 }),
        { ok: false, status: 403 },
        NOW,
      )[0].state,
    ).toBe("failed");
  });
  it("a success is done, and confirmed only when the server said the copy matched", () => {
    const q = Q.enqueue([], [vid(1)]).queue;
    expect(Q.recordOutcome(q, q[0].id, { ok: true, status: 201, confirmed: true }, NOW)[0]).toMatchObject({
      state: "done",
      confirmed: true,
    });
    expect(Q.recordOutcome(q, q[0].id, { ok: true, status: 201 }, NOW)[0]).toMatchObject({
      state: "done",
      confirmed: false,
    });
  });
  it("leaves the other items alone and does not change its input", () => {
    const q = Q.enqueue([], [vid(1), vid(2)]).queue,
      before = JSON.stringify(q);
    const r = Q.recordOutcome(q, q[0].id, { ok: false, status: 503 }, NOW, () => 1);
    expect(r[1]).toBe(q[1]);
    expect(JSON.stringify(q)).toBe(before);
  });
});

describe("reconnected: the sync within 30 s of getting the network back", () => {
  it("brings forward an item that waited for the network, within the spread, and leaves a server-imposed wait alone", () => {
    let q = Q.enqueue([], [vid(1), vid(2)]).queue;
    q = Q.recordOutcome(q, q[0].id, { ok: false, status: null }, NOW, () => 1);
    for (let i = 0; i < 6; i++) q = Q.recordOutcome(q, q[0].id, { ok: false, status: null }, NOW, () => 1); // a long wait after many failures
    q = Q.recordOutcome(q, q[1].id, { ok: false, status: 429, retryAfter: "600" }, NOW, () => 0);
    const later = NOW + 5000,
      r = Q.reconnected(q, later, () => 0.5);
    expect(r[0].notBefore).toBe(later + Math.floor(0.5 * Q.RECONNECT_SPREAD_MS));
    expect(r[1].notBefore).toBe(q[1].notBefore);
  });
  it("never moves an item later, and every item that waited for the network is due within the spread (property)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),
        fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }),
        (fails, rnd) => {
          let q = Q.enqueue([], [vid(1)]).queue;
          for (let i = 0; i < Math.min(fails, MAX_ATTEMPTS - 1); i++)
            q = Q.recordOutcome(q, q[0].id, { ok: false, status: null }, NOW, () => rnd);
          const t = NOW + 1000,
            r = Q.reconnected(q, t, () => rnd);
          return (
            (r[0].notBefore ?? 0) <= (q[0].notBefore ?? 0) &&
            (r[0].notBefore ?? 0) <= t + Q.RECONNECT_SPREAD_MS &&
            (r[0].notBefore ?? 0) < 30_000 + t
          );
        },
      ),
      { numRuns: 100 },
    );
  });
  it("leaves pending, done and failed items alone", () => {
    const q = Q.enqueue([], [vid(1)]).queue;
    expect(Q.reconnected(q, NOW)).toEqual(q);
  });
});

describe("retryByHand and summary", () => {
  it("a failed item goes back to pending with no failures; nothing else changes", () => {
    let q = Q.enqueue([], [vid(1), vid(2)]).queue;
    q = Q.recordOutcome(q, q[0].id, { ok: false, status: 422 }, NOW);
    const r = Q.retryByHand(q, q[0].id);
    expect(r[0]).toMatchObject({ state: "pending", failures: 0 });
    expect(Q.retryByHand(q, q[1].id)[1]).toEqual(q[1]);
  });
  it("counts by state", () => {
    let q = Q.enqueue([], [vid(1), vid(2), vid(3), vid(4)]).queue;
    q = Q.recordOutcome(q, q[0].id, { ok: true, status: 200 }, NOW);
    q = Q.recordOutcome(q, q[1].id, { ok: false, status: 503 }, NOW);
    q = Q.recordOutcome(q, q[2].id, { ok: false, status: 400 }, NOW);
    expect(Q.summary(q)).toEqual({ total: 4, pending: 1, waiting: 1, done: 1, failed: 1 });
  });
});

describe("canDeleteLocal: only after the server confirmed the very bytes that were signed", () => {
  const done = {
    id: "x",
    kind: /** @type {const} */ ("video"),
    athleteId: 7,
    state: /** @type {const} */ ("done"),
    failures: 0,
    confirmed: true,
    sha256: "a".repeat(64),
    bytes: 1000,
  };
  it("is true when the server's hash and size match the declaration's", () => {
    expect(Q.canDeleteLocal(done, { sha256: "a".repeat(64), bytes: 1000 })).toBe(true);
  });
  it("is false for anything else: no confirmation, another hash, another size, no server copy, not done, not a video, no hash on record", () => {
    expect(Q.canDeleteLocal({ ...done, confirmed: false }, { sha256: "a".repeat(64), bytes: 1000 })).toBe(false);
    expect(Q.canDeleteLocal(done, { sha256: "b".repeat(64), bytes: 1000 })).toBe(false);
    expect(Q.canDeleteLocal(done, { sha256: "a".repeat(64), bytes: 999 })).toBe(false);
    expect(Q.canDeleteLocal(done, null)).toBe(false);
    expect(Q.canDeleteLocal(done, {})).toBe(false);
    expect(Q.canDeleteLocal({ ...done, state: "waiting" }, { sha256: "a".repeat(64), bytes: 1000 })).toBe(false);
    expect(Q.canDeleteLocal({ ...done, kind: "photo" }, { sha256: "a".repeat(64), bytes: 1000 })).toBe(false);
    const noHash = { ...done, sha256: undefined };
    expect(Q.canDeleteLocal(noHash, { sha256: undefined, bytes: 1000 })).toBe(false);
  });
});

describe("withdrawals (sync fix T1)", () => {
  const wd = () => Q.enqueue([], [{ kind: "withdrawal", athleteId: 3, key: "uid-3" }]).queue;
  it("recordOutcome never parks a withdrawal, whatever the answer and however often it fails", () => {
    let q = wd();
    for (const status of [401, 422, 400, 403, 409, 503, null])
      q = Q.recordOutcome(q, q[0].id, { ok: false, status }, NOW, () => 1);
    for (let i = 0; i < MAX_ATTEMPTS * 3; i++)
      q = Q.recordOutcome(q, q[0].id, { ok: false, status: 503 }, NOW, () => 1);
    expect(q[0].state).toBe("waiting");
  });
  it("a video still parks on a rejection, so the rule is only for withdrawals", () => {
    const q = Q.enqueue([], [vid(1)]).queue;
    expect(Q.recordOutcome(q, q[0].id, { ok: false, status: 422 }, NOW, () => 1)[0].state).toBe("failed");
  });
  it("a withdrawal that failed and was parked by an earlier version is brought back as pending, and nothing else is touched", () => {
    const parked = {
      ...wd()[0],
      state: /** @type {const} */ ("failed"),
      failures: MAX_ATTEMPTS,
      lastError: "HTTP 422",
    };
    const video = {
      ...Q.enqueue([], [vid(1)]).queue[0],
      state: /** @type {const} */ ("failed"),
      failures: MAX_ATTEMPTS,
    };
    const out = Q.reviveWithdrawals([parked, video]);
    expect(out[0]).toMatchObject({ kind: "withdrawal", state: "pending", failures: 0, lastError: "" });
    expect(out[1]).toEqual(video);
  });
  it("withdrawalsWaiting counts the withdrawals still in the queue, for the banner", () => {
    expect(Q.withdrawalsWaiting([])).toBe(0);
    expect(Q.withdrawalsWaiting([...wd(), ...Q.enqueue([], [vid(1)]).queue])).toBe(1);
  });
});

describe("offline tries (sync fix T1)", () => {
  it("an item that is offline for ever stays waiting for the network, and a reconnection brings it forward", () => {
    let q = Q.enqueue([], [vid(1)]).queue;
    for (let i = 0; i < MAX_ATTEMPTS * 3; i++)
      q = Q.recordOutcome(q, q[0].id, { ok: false, status: null }, NOW, () => 1);
    expect(q[0]).toMatchObject({ state: "waiting", failures: 0, waitingForNetwork: true });
    expect(/** @type {number} */ (Q.reconnected(q, NOW + 1, () => 0)[0].notBefore)).toBe(NOW + 1);
  });
  it("retry by hand clears the offline count too", () => {
    const failed = {
      ...Q.enqueue([], [vid(1)]).queue[0],
      state: /** @type {const} */ ("failed"),
      failures: 3,
      networkFailures: 9,
    };
    expect(Q.retryByHand([failed], failed.id)[0]).toMatchObject({ state: "pending", failures: 0, networkFailures: 0 });
  });
});
