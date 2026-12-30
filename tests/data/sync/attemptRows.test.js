// The attempts the sync sends for one test. The server takes the best of the VALID attempts it receives
// (backend/app/deid.py), so an attempt
// that does not count (set aside by a retake, C23, or beyond the permitted number, KHOJ) must go as not valid, with
// the reason, and keep its audit.
import { describe, it, expect } from "vitest";
import { syncAttempts } from "@src/sync/attemptRows.js";
import { markRetake, appendAttempt } from "@src/scoring/attempts.js";

/** @param {{ok: boolean, history?: any[]}} r @returns {any[]} */
const H = r => {
  if (!r.ok || !r.history) throw new Error("expected the call to succeed");
  return r.history;
};
/** @param {number|null} v @param {Record<string, unknown>} [x] @returns {import("@src/scoring/attempts.js").Attempt} */
const a = (v, x = {}) => ({
  valid: v !== null,
  value: v,
  unit: "cm",
  confidence: "GREEN",
  reasons: [],
  method: { code: "METHOD_X" },
  audit: [],
  ...x,
});

describe("what is sent for each attempt", () => {
  it("a counted attempt goes as it is, numbered by its place in the history", () => {
    const rows = syncAttempts("7", "vertical_jump", [a(30), a(41)], 3, () => {});
    expect(rows.map(r => [r.attempt_no, r.valid, r.value, r.attempt_id])).toEqual([
      [1, true, 30, "7:vertical_jump:1"],
      [2, true, 41, "7:vertical_jump:2"],
    ]);
  });
  it("an attempt beyond the permitted number goes as not valid with the reason ATTEMPT_NOT_COUNTED, so the server cannot pick it", () => {
    const rows = syncAttempts("7", "sprint_30m", [a(5.4), a(5.9), a(4.9)], 2, () => {});
    expect(rows[2]).toMatchObject({ valid: false, value: null, confidence: "RED" });
    expect(rows[2].reasons).toEqual([{ code: "ATTEMPT_NOT_COUNTED", params: { permitted: 2 } }]);
  });
  it('a set-aside attempt ("retake: not a fair opportunity") goes as not valid with ATTEMPT_RETAKEN and the audit line naming the reason and the replacement', () => {
    let h = [a(null, { video: { key: "v:7:sit_ups:1:x", durationSec: 40 } })];
    h = H(markRetake(h, 1, "RETAKE_INTERRUPTED", { atMs: 5, by: "Coach" }));
    h = H(appendAttempt(h, a(21, { video: { key: "v:7:sit_ups:2:y" } }), 1));
    const rows = syncAttempts("7", "sit_ups", h, 1, () => {});
    expect(rows[0]).toMatchObject({ valid: false, value: null, attempt_id: "v:7:sit_ups:1:x" });
    expect(rows[0].reasons).toEqual([{ code: "ATTEMPT_RETAKEN", params: { why: "RETAKE_INTERRUPTED", by: 2 } }]);
    expect(
      rows[0].audit.some(
        (/** @type {any} */ x) => x.code === "AUDIT_RETAKE" && /not a fair opportunity/i.test(x.detail),
      ),
    ).toBe(true);
    expect(rows[1]).toMatchObject({ valid: true, value: 21 });
    expect(rows[1].audit.some((/** @type {any} */ x) => x.code === "AUDIT_REPLACES")).toBe(true);
  });
  it("a set-aside attempt with no replacement yet says so (by is empty)", () => {
    const h = H(markRetake([a(30)], 1, "RETAKE_OTHER", { atMs: 5, by: "" }));
    expect(syncAttempts("7", "height", h, 1, () => {})[0].reasons).toEqual([
      { code: "ATTEMPT_RETAKEN", params: { why: "RETAKE_OTHER", by: null } },
    ]);
  });
  it("sends at most the 12 attempts the server accepts, with their true numbers, and never drops a counted one (14 valid jumps, 3 permitted)", () => {
    const rows = syncAttempts(
      "7",
      "vertical_jump",
      Array.from({ length: 14 }, (_, i) => a(i)),
      3,
      () => {},
    );
    expect(rows).toHaveLength(12);
    expect(rows.slice(0, 3).map(r => [r.attempt_no, r.valid])).toEqual([
      [1, true],
      [2, true],
      [3, true],
    ]); // the three that count are all there
    expect(rows[11].attempt_no).toBe(14);
  });
  it("Height: an earlier reading goes as not valid (ATTEMPT_SUPERSEDED) with an audit line holding its value and time, so the server sees only the latest", () => {
    const rows = syncAttempts(
      "7",
      "height",
      [a(171.2, { atMs: Date.UTC(2026, 11, 8, 10, 15) }), a(170.4, { atMs: Date.UTC(2026, 11, 8, 10, 20) })],
      Infinity,
      () => {},
    );
    expect(rows[0]).toMatchObject({ valid: false, value: null });
    expect(rows[0].reasons).toEqual([{ code: "ATTEMPT_SUPERSEDED", params: { by: 2 } }]);
    expect(rows[0].audit.find((/** @type {any} */ x) => x.code === "AUDIT_SUPERSEDED").params).toEqual({
      n: 1,
      value: 171.2,
      unit: "cm",
      by: 2,
      at: "2026-12-08T10:15:00.000Z",
    });
    expect(rows[1]).toMatchObject({ valid: true, value: 170.4 });
  });
  it("a technical rejection goes as it is (not valid, its own reason): it never used an attempt", () => {
    const rows = syncAttempts(
      "7",
      "sit_ups",
      [a(null, { reasons: [{ code: "PHONE_NOT_STEADY" }] }), a(20)],
      1,
      () => {},
    );
    expect(rows.map(r => [r.valid, r.attempt_no])).toEqual([
      [false, 1],
      [true, 2],
    ]);
    expect(rows[0].reasons).toEqual([{ code: "PHONE_NOT_STEADY", params: {} }]);
  });
  it("MAJOR 2: with more than 12 entries the counted attempt is still sent, valid: the oldest technical rejections are dropped first", () => {
    const tech = () => a(null, { reasons: [{ code: "PHONE_NOT_STEADY" }] });
    const hist = [a(150), ...Array.from({ length: 13 }, tech)]; // one valid Height reading, then 13 technical rejections
    const logged = /** @type {any[]} */ ([]);
    const rows = syncAttempts("7", "height", hist, Infinity, e => logged.push(e));
    expect(rows).toHaveLength(12);
    expect(rows.some(r => r.valid && r.value === 150)).toBe(true);
    expect(rows.map(r => r.attempt_no)).toEqual([...rows.map(r => r.attempt_no)].sort((x, y) => x - y)); // order and numbers unchanged
    expect(rows[0].attempt_no).toBe(1);
    expect(logged).toEqual([
      { code: "SYNC_ATTEMPTS_TRUNCATED", total: 14, sent: 12, dropped: 2, droppedNumbers: [2, 3] },
    ]);
  });
  it("MAJOR 2: an early set-aside attempt in a long history is still sent as not valid (the server may hold it as valid from an earlier sync)", () => {
    const first = a(60, { retake: { code: "RETAKE_OTHER", atMs: 1, by: "" } });
    const tech = () => a(null, { reasons: [{ code: "PHONE_NOT_STEADY" }] });
    const rows = syncAttempts(
      "7",
      "vertical_jump",
      [first, a(40, { replaces: 1 }), ...Array.from({ length: 13 }, tech)],
      3,
      () => {},
    );
    expect(rows[0]).toMatchObject({ attempt_no: 1, valid: false });
    expect(rows[0].reasons[0].code).toBe("ATTEMPT_RETAKEN");
    expect(rows.find(r => r.attempt_no === 2)).toMatchObject({ valid: true, value: 40 });
  });
  it("MAJOR 2: when the non-technical entries alone are more than 12, the counted ones and the newest others are kept, and the cut is logged", () => {
    const hist = Array.from({ length: 16 }, (_, i) => a(100 + i)); // Height: 16 readings, the last one counts, 15 are superseded
    const logged = /** @type {any[]} */ ([]);
    const rows = syncAttempts("7", "height", hist, Infinity, e => logged.push(e));
    expect(rows).toHaveLength(12);
    expect(rows.filter(r => r.valid).map(r => r.value)).toEqual([115]);
    expect(rows[rows.length - 1].attempt_no).toBe(16);
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({ code: "SYNC_ATTEMPTS_TRUNCATED", total: 16, sent: 12, dropped: 4 });
  });
  it("up to 12 entries nothing is cut and nothing is logged", () => {
    const logged = /** @type {any[]} */ ([]);
    expect(
      syncAttempts(
        "7",
        "height",
        Array.from({ length: 12 }, (_, i) => a(i)),
        Infinity,
        e => logged.push(e),
      ),
    ).toHaveLength(12);
    expect(logged).toEqual([]);
  });
});
