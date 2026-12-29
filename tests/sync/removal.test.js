// What the page does with the queue and the sent-marks when an athlete is removed, as pure rules
// (src/sync/removal.js), so they are tested by behaviour and not by reading the page source.
import { describe, it, expect } from "vitest";
import { removalBlocked, queueAfterRemoval, batchSentEffects } from "@src/sync/removal.js";

/** @param {string} id @param {string|number} athleteId @param {string} kind */
const item = (id, athleteId, kind = "video") =>
  /** @type {any} */ ({ id, kind, athleteId, state: "pending", failures: 0 });

describe("removing an athlete while a sync run is in progress", () => {
  it("is refused, with a code and a message in both languages", () => {
    const b = removalBlocked({ syncing: true });
    expect(b).toMatchObject({ blocked: true, code: "REMOVE_WHILE_SYNCING" });
    if (b.blocked) {
      expect(b.en.length).toBeGreaterThan(10);
      expect(b.hi).toMatch(/[ऀ-ॿ]/);
    }
  });
  it("is allowed when no run is in progress", () => {
    expect(removalBlocked({ syncing: false })).toEqual({ blocked: false });
  });
});

describe("the queue after a removal", () => {
  it("drops every item of that athlete only, and queues the withdrawal with the server's id", () => {
    const q = queueAfterRemoval([item("a", "1"), item("b", "2"), item("c", 1)], "1", "uid-1");
    expect(q.map(i => i.id)).toEqual(["b", "withdrawal:1::"]);
    expect(q[1]).toMatchObject({ kind: "withdrawal", athleteId: "1", key: "uid-1", state: "pending" });
  });
  it("queues no withdrawal for an athlete the server never received", () => {
    expect(queueAfterRemoval([item("a", "1")], "1", undefined)).toEqual([]);
  });
  it("does not queue a second withdrawal for the same athlete", () => {
    const once = queueAfterRemoval([], "1", "uid-1");
    expect(queueAfterRemoval(once, "1", "uid-1")).toHaveLength(1);
  });
});

describe("the server's answer to a batch for an athlete who was removed in the meantime", () => {
  const sent = { ids: ["1", "2"], fps: { 1: "f1", 2: "f2" }, uids: { 1: "uid-1", 2: "uid-2" } };
  it("marks only the athletes that still exist: the removed one gets no fingerprint and no server id back", () => {
    const e = batchSentEffects(sent, new Set(["1"]));
    expect(e.fps).toEqual({ 1: "f1" });
    expect(e.uids).toEqual({ 1: "uid-1" });
  });
  it("asks for the erase of a removed athlete the server now holds (its data arrived after the phone forgot it)", () => {
    expect(batchSentEffects(sent, new Set(["1"])).orphans).toEqual([{ athleteId: "2", uid: "uid-2" }]);
  });
  it("asks for nothing when the server gave no id for the removed athlete", () => {
    expect(batchSentEffects({ ids: ["2"], fps: { 2: "f2" }, uids: {} }, new Set()).orphans).toEqual([]);
  });
  it("marks everyone when nobody was removed", () => {
    const e = batchSentEffects(sent, new Set(["1", "2"]));
    expect(e).toEqual({ fps: sent.fps, uids: sent.uids, orphans: [] });
  });
});
