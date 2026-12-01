// The retry schedule of the sync queue.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import * as B from "@src/sync/backoff.js";

describe("parseRetryAfter", () => {
  it("reads seconds", () => { expect(B.parseRetryAfter("120", 0)).toBe(120_000); expect(B.parseRetryAfter(" 7 ", 0)).toBe(7000); });
  it("reads an HTTP date relative to now, and never gives a negative wait", () => {
    const now = Date.parse("2026-12-05T10:00:00Z");
    expect(B.parseRetryAfter("Sat, 05 Dec 2026 10:00:30 GMT", now)).toBe(30_000);
    expect(B.parseRetryAfter("Sat, 05 Dec 2026 09:00:00 GMT", now)).toBe(0);
  });
  it("gives null for nothing, for words, and for a negative or fractional number", () => {
    for (const v of [null, undefined, "", "soon", "-5", "1.5", "12abc"]) expect(B.parseRetryAfter(v, 0)).toBeNull();
  });
  it("does not obey a Retry-After longer than an hour: it is capped (a bug or an attack must not park the queue for days)", () => {
    expect(B.parseRetryAfter("999999", 0)).toBe(B.MAX_RETRY_AFTER_MS);
    expect(B.parseRetryAfter("Fri, 01 Jan 2100 00:00:00 GMT", 0)).toBe(B.MAX_RETRY_AFTER_MS);
  });
});

describe("isRetryable", () => {
  it("retries no response, a busy server and a server error", () => { for (const s of [null, 408, 425, 429, 500, 502, 503, 504]) expect(B.isRetryable(s), String(s)).toBe(true); });
  it("does not retry what the server rejected for its content or the key, or 'not implemented'", () => { for (const s of [400, 401, 403, 404, 409, 413, 422, 501]) expect(B.isRetryable(s), String(s)).toBe(false); });
  it("does not retry success or a redirect", () => { for (const s of [200, 201, 204, 301]) expect(B.isRetryable(s)).toBe(false); });
});

describe("nextDelayMs", () => {
  const low = () => 0, high = () => 1;
  it("doubles each time, between half and the whole of the step", () => {
    expect(B.nextDelayMs({ failures: 1, random: high })).toBe(2000);
    expect(B.nextDelayMs({ failures: 1, random: low })).toBe(1000);
    expect(B.nextDelayMs({ failures: 4, random: high })).toBe(16000);
    expect(B.nextDelayMs({ failures: 4, random: low })).toBe(8000);
  });
  it("stops growing at the maximum", () => { expect(B.nextDelayMs({ failures: 40, random: high })).toBe(B.MAX_DELAY_MS); expect(B.nextDelayMs({ failures: 1000, random: high })).toBe(B.MAX_DELAY_MS); });
  it("never waits less than the server's Retry-After, and the Retry-After wins when it is longer", () => {
    expect(B.nextDelayMs({ failures: 1, retryAfterMs: 30_000, random: low })).toBe(30_000);
    expect(B.nextDelayMs({ failures: 10, retryAfterMs: 1000, random: high })).toBe(B.MAX_DELAY_MS);
  });
  it("treats 0 or fewer failures as the first", () => { expect(B.nextDelayMs({ failures: 0, random: high })).toBe(2000); expect(B.nextDelayMs({ failures: -3, random: high })).toBe(2000); });
  it("stays between half the step and the maximum for any failures count and random value (property)", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 200 }), fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }), (f, r) => {
      const d = B.nextDelayMs({ failures: f, random: () => r }), step = Math.min(B.MAX_DELAY_MS, B.BASE_DELAY_MS * 2 ** (f - 1));
      return d >= Math.round(step / 2) && d <= B.MAX_DELAY_MS;
    }), { numRuns: 300 });
  });
  it("does not grow with the number of failures (monotone in the step) for the same random value (property)", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 60 }), f => B.nextDelayMs({ failures: f + 1, random: () => 0.5 }) >= B.nextDelayMs({ failures: f, random: () => 0.5 })), { numRuns: 100 });
  });
});

describe("afterAttempt", () => {
  const now = 1_000_000;
  /** @type {import("@src/sync/backoff.js").QueueItem} */
  const item = { state: "pending", failures: 0 };
  it("a success finishes the item", () => { expect(B.afterAttempt(item, { ok: true, status: 201 }, now)).toEqual({ state: "done", failures: 0 }); });
  it("a network failure waits and counts", () => {
    const r = B.afterAttempt(item, { ok: false, status: null }, now, () => 1);
    expect(r).toEqual({ state: "waiting", failures: 1, notBefore: now + 2000, lastError: "no connection" });
  });
  it("honours Retry-After on a 429", () => {
    const r = B.afterAttempt(item, { ok: false, status: 429, retryAfter: "90" }, now, () => 0);
    expect(r.notBefore).toBe(now + 90_000); expect(r.state).toBe("waiting");
  });
  it("a rejected request is failed at once, with the status, and is not retried", () => {
    expect(B.afterAttempt(item, { ok: false, status: 422 }, now)).toEqual({ state: "failed", failures: 1, lastError: "HTTP 422" });
    expect(B.afterAttempt(item, { ok: false, status: 401 }, now).state).toBe("failed");
  });
  it("parks an item as failed after the maximum number of tries", () => {
    expect(B.afterAttempt({ state: "waiting", failures: B.MAX_ATTEMPTS - 1 }, { ok: false, status: 503 }, now).state).toBe("failed");
    expect(B.afterAttempt({ state: "waiting", failures: B.MAX_ATTEMPTS - 2 }, { ok: false, status: 503 }, now).state).toBe("waiting");
  });
  it("keeps a given error text", () => { expect(B.afterAttempt(item, { ok: false, status: null, error: "timeout" }, now).lastError).toBe("timeout"); });
});

describe("isDue", () => {
  it("a pending item is due; a waiting one only from notBefore on; done and failed never", () => {
    expect(B.isDue({ state: "pending", failures: 0 }, 5)).toBe(true);
    expect(B.isDue({ state: "waiting", failures: 1, notBefore: 100 }, 99)).toBe(false);
    expect(B.isDue({ state: "waiting", failures: 1, notBefore: 100 }, 100)).toBe(true);
    expect(B.isDue({ state: "done", failures: 0 }, 1e12)).toBe(false);
    expect(B.isDue({ state: "failed", failures: 12 }, 1e12)).toBe(false);
  });
});
