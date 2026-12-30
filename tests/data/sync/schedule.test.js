// When the next sync run starts (src/sync/schedule.js): the rule that makes "an offline queue syncs within 30 s of
// reconnection" true in the worst case (senior MAJOR-4).
// A fake clock drives the real queue reducers (reconnected, isDue) and the real scheduling functions; the page only
// starts a timer with the number they give.
import { describe, it, expect } from "vitest";
import { delayAfterRun, reconnectRuns, SYNC_TICK_MS, MIN_RERUN_MS } from "@src/sync/schedule.js";
import { reconnected, recordOutcome, RECONNECT_SPREAD_MS } from "@src/sync/queue.js";
import { isDue } from "@src/sync/backoff.js";
import { makePhone } from "../../helpers/syncWorld.js";

const TARGET_MS = 30_000; // the owner's requirement: an offline queue syncs within 30 s of reconnection
/**
 * @param {number} n items that went waiting for the network a while ago, with long backoffs (the worst case: up to
 *   15 min).
 */
const waitingQueue = n => {
  /** @type {any[]} */ let q = Array.from({ length: n }, (_, i) => ({
    id: `video:${i}`,
    kind: "video",
    athleteId: "1",
    testKey: "t",
    attemptNo: i,
    state: "pending",
    failures: 0,
  }));
  for (const it of q) q = recordOutcome(q, it.id, { ok: false, status: null, error: "no connection" }, 0, () => 1); // backoff with the largest jitter
  return q.map(i => ({ ...i, notBefore: 10 * 60_000 }));
};

/**
 * The page's timers in miniature. `online` is when the connection returns; `tickPhase` where the 30 s interval
 * happens to be; `rerun` switches the rule under test.
 * @param {{random: number, tickPhase: number, rerun: boolean}} o
 * @returns {number} the longest time from the online event to an attempt at any item
 */
function worstWait({ random, tickPhase, rerun }) {
  const online = 1_000_000;
  let q = reconnected(
    waitingQueue(5).map((i, k) => ({ ...i, notBefore: online + 60_000 * (k + 1) })),
    online,
    () => random,
  );
  const attempted = new Map();
  /** @type {number[]} */ const runs = (rerun ? reconnectRuns() : [reconnectRuns()[0]]).map(d => online + d); // before the rule: one run at +1 s only
  for (let t = online - SYNC_TICK_MS + tickPhase; t < online + 5 * 60_000; t += SYNC_TICK_MS)
    if (t > online) runs.push(t); // the interval, phase arbitrary
  const queueOfRuns = runs.sort((a, b) => a - b);
  while (queueOfRuns.length) {
    const now = /** @type {number} */ (queueOfRuns.shift());
    for (const i of q) if (!attempted.has(i.id) && isDue(i, now)) attempted.set(i.id, now);
    q = q.filter(i => !attempted.has(i.id));
    const left = q.length;
    if (rerun && left) {
      const d = delayAfterRun({ outcome: "partial", queue: q, now });
      if (d !== null) {
        queueOfRuns.push(now + d);
        queueOfRuns.sort((a, b) => a - b);
      }
    }
    if (!left) break;
  }
  return Math.max(...[...attempted.values()].map(t => t - online), attempted.size === 5 ? 0 : Infinity);
}

describe("the longest wait after the phone is online again", () => {
  const randoms = [0, 0.01, 0.5, 0.99, 0.999999];
  it("is under 30 s for every network-waiting item, whatever the random delay and wherever the 30 s timer happens to be", () => {
    let worst = 0;
    for (const random of randoms)
      for (let tickPhase = 0; tickPhase < SYNC_TICK_MS; tickPhase += 500)
        worst = Math.max(worst, worstWait({ random, tickPhase, rerun: true }));
    expect(worst).toBeLessThanOrEqual(RECONNECT_SPREAD_MS + 1000); // about 16 s, as the senior review asked
    expect(worst).toBeLessThan(TARGET_MS);
  });
  it("was not under 30 s before the rule (one run at +1 s, then the 30 s timer): the test can fail", () => {
    let worst = 0;
    for (const random of randoms)
      for (let tickPhase = 0; tickPhase < SYNC_TICK_MS; tickPhase += 500)
        worst = Math.max(worst, worstWait({ random, tickPhase, rerun: false }));
    expect(worst).toBeGreaterThan(TARGET_MS);
  });
});

describe("the delay after a run", () => {
  const q = (/** @type {number} */ notBefore) =>
    /** @type {any[]} */ ([{ id: "a", kind: "video", athleteId: "1", state: "waiting", failures: 1, notBefore }]);
  it("is the time to the next item that is due, when that is sooner than the 30 s timer", () => {
    expect(delayAfterRun({ outcome: "partial", queue: q(1000 + 7000), now: 1000 })).toBe(7000);
  });
  it("is capped at the 30 s timer: a long backoff is left to the timer", () => {
    expect(delayAfterRun({ outcome: "partial", queue: q(1000 + 600_000), now: 1000 })).toBe(SYNC_TICK_MS);
  });
  it("never starts a run in a tight loop: an item that is due already schedules nothing (the 30 s timer takes it); one due very soon waits MIN_RERUN_MS", () => {
    expect(delayAfterRun({ outcome: "partial", queue: q(500), now: 1000 })).toBeNull();
    expect(delayAfterRun({ outcome: "partial", queue: q(1200), now: 1000 })).toBe(MIN_RERUN_MS);
  });
  it("starts nothing when the run is not partial (done, offline, stopped by the camera screen, refused key) or nothing is waiting by time", () => {
    for (const outcome of /** @type {const} */ (["done", "offline", "stopped", "auth"]))
      expect(delayAfterRun({ outcome, queue: q(2000), now: 1000 }), outcome).toBeNull();
    expect(
      delayAfterRun({
        outcome: "partial",
        queue: [{ id: "f", kind: "video", athleteId: "1", state: "failed", failures: 12 }],
        now: 1000,
      }),
    ).toBeNull();
  });
  it("after the real runner ends a run as partial with an item due in 9 s, the next run is 9 s away", async () => {
    const P = makePhone({
      base: "http://x",
      fetchFn: /** @type {any} */ (
        async () => {
          throw new Error("no");
        }
      ),
      bridge: null,
    });
    P.queue = [
      {
        id: "video:1:t:1",
        kind: "video",
        athleteId: "1",
        testKey: "t",
        attemptNo: 1,
        key: "k",
        signed: true,
        state: "waiting",
        failures: 1,
        notBefore: P.clock.t + 9000,
        waitingForNetwork: true,
      },
    ];
    const r = await P.run({ changedAthletes: () => [], mediaCandidates: () => [] });
    expect(r.outcome).toBe("partial");
    expect(delayAfterRun({ outcome: r.outcome, queue: P.queue, now: P.clock.t })).toBe(9000);
  });
});

describe("the runs the phone starts when it is online again", () => {
  it("are one a second later and one just after the longest random delay of the reconnection spread", () => {
    expect(reconnectRuns()).toEqual([1000, RECONNECT_SPREAD_MS + 1000]);
  });
});

describe("a past-due item that a run skipped cannot make the phone rerun every second (senior round 2, R2-4)", () => {
  const item = (/** @type {number} */ notBefore) =>
    /** @type {any} */ ({
      id: "video:1",
      kind: "video",
      athleteId: "1",
      testKey: "t",
      attemptNo: 1,
      state: "waiting",
      failures: 1,
      notBefore,
    });
  it("only an item whose time is still ahead schedules a follow-up run", () => {
    expect(delayAfterRun({ outcome: "partial", queue: [item(5_000)], now: 1_000 })).toBe(4_000);
    expect(delayAfterRun({ outcome: "partial", queue: [item(1_500)], now: 1_000 })).toBe(MIN_RERUN_MS); // soon: never faster than the floor
    expect(delayAfterRun({ outcome: "partial", queue: [item(10 * 60_000)], now: 1_000 })).toBe(SYNC_TICK_MS); // far: the 30 s timer is enough
  });
  it("an item already due (its time has passed) and left behind by the run schedules nothing: the 30 s timer picks it up", () => {
    expect(delayAfterRun({ outcome: "partial", queue: [item(900)], now: 1_000 })).toBeNull();
    expect(delayAfterRun({ outcome: "partial", queue: [item(1_000)], now: 1_000 })).toBeNull();
    expect(delayAfterRun({ outcome: "partial", queue: [item(900), item(5_000)], now: 1_000 })).toBe(4_000); // a future one still counts
  });
});
