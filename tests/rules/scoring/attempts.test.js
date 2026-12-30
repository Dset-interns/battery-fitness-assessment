// Which attempts count (KHOJ: "best of the permitted attempts"; ruling C23: the assessor may retake an attempt).
// Names quote the clause.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  attemptsView,
  bestOfPermitted,
  appendAttempt,
  markRetake,
  cellResult,
  photoForReading,
} from "@src/scoring/attempts.js";
import { recountResults } from "@src/scoring/recount.js";
import { bestAttempt } from "@src/scoring/best.js";
import { present } from "../../helpers/narrow.js";

/** @typedef {import("@src/scoring/attempts.js").Attempt} Attempt */
/** @param {number|null} value @param {Record<string, any>} [extra] @returns {Attempt} */
const a = (value, extra = {}) => ({
  valid: value !== null,
  value,
  unit: "cm",
  confidence: "GREEN",
  reasons: [],
  method: { code: "M" },
  audit: [],
  ...extra,
});
/** @param {Array<number|null>} vs @returns {Attempt[]} */
const hist = vs => vs.map(v => a(v));
/**
 * The history of a call that must have succeeded.
 * @param {{ok: boolean, history?: Attempt[]}} r
 * @returns {Attempt[]}
 */
const H = r => {
  if (!r.ok || !r.history) throw new Error("expected the call to succeed: " + JSON.stringify(r));
  return r.history;
};
const BY = { atMs: 1000, by: "Coach" };

describe('KHOJ Test 4: "permitted three attempts, and the best jump will be considered": only the first three count', () => {
  it("a fourth, better attempt does not count", () => {
    expect(present(bestOfPermitted("vertical_jump", hist([30, 35, 33, 50]), 3)).value).toBe(35);
  });
  it("the first N attempts are the counted ones, in the order made", () => {
    const v = attemptsView(hist([30, 35, 33, 50]), 3);
    expect(v.entries.map(e => e.status)).toEqual(["counted", "counted", "counted", "not_counted"]);
    expect(v.counted.map(x => x.value)).toEqual([30, 35, 33]);
  });
  it("is the same as the plain best when no more than N attempts were made", () => {
    const h = hist([30, 41, 38]);
    expect(bestOfPermitted("vertical_jump", h, 3)).toBe(bestAttempt("vertical_jump", h));
  });
});

describe('KHOJ Test 7: "Two trials are allowed... the best time out of two attempts"', () => {
  it("a third, faster run does not count", () => {
    expect(present(bestOfPermitted("sprint_30m", hist([5.4, 5.9, 4.9]), 2)).value).toBe(5.4);
  });
});

describe('KHOJ Test 8 and ruling C22: "One attempt will be given"', () => {
  it("only the first shuttle run counts, and no second recording is allowed", () => {
    const first = appendAttempt([], a(9.4), 1);
    expect(first.ok).toBe(true);
    const second = appendAttempt(H(first), a(8.0), 1);
    expect(second).toEqual({ ok: false, code: "ATTEMPTS_FULL" });
  });
});

describe("a fouled attempt still uses up an attempt (the brief; KHOJ Test 9: a foul nullifies the sit-up count)", () => {
  it("a rejected attempt takes a slot", () => {
    const v = attemptsView([a(null, { rejectKind: "foul" }), a(30)], 3);
    expect(v.slotsUsed).toBe(2);
    expect(v.slotsLeft).toBe(1);
  });
  it("a rejection that is not a foul takes a slot too: only the assessor's retake frees one (C23)", () => {
    const v = attemptsView([a(null, { rejectKind: "nothing" })], 1);
    expect(v.canRecord).toBe(false);
  });
  it("three fouled jumps leave no attempt and no score", () => {
    const h = [a(null), a(null), a(null)];
    expect(bestOfPermitted("broad_jump", h, 3)).toBeNull();
    expect(attemptsView(h, 3).canRecord).toBe(false);
  });
});

describe('ruling C23: "upto the assessor if they want to retake an attempt"; KHOJ Test 9: "unless the tester believes the athlete has not had a fair opportunity"', () => {
  it("a retake frees the slot, and the new attempt replaces the set-aside one", () => {
    const h1 = H(appendAttempt([], a(null, { rejectKind: "nothing" }), 1));
    expect(appendAttempt(h1, a(22), 1).ok).toBe(false); // full until the assessor decides
    const r = markRetake(h1, 1, "RETAKE_INTERRUPTED", BY);
    expect(r.ok).toBe(true);
    const h2 = H(r);
    expect(attemptsView(h2, 1).canRecord).toBe(true);
    const ap = appendAttempt(h2, a(22), 1);
    expect(ap.ok).toBe(true);
    const h3 = H(ap);
    const v = attemptsView(h3, 1);
    expect(v.entries.map(e => e.status)).toEqual(["retaken", "counted"]);
    expect(v.entries[0].replacedBy).toBe(2);
    expect(v.entries[1].replaces).toBe(1);
    expect(present(bestOfPermitted("sit_ups", h3, 1)).value).toBe(22);
  });
  it("a set-aside attempt never counts, even with the best number", () => {
    const h = H(markRetake(hist([30, 99, 31]), 2, "RETAKE_EQUIPMENT", BY));
    expect(present(bestOfPermitted("vertical_jump", h, 3)).value).toBe(31);
  });
  it("the audit names the replaced attempt, with the reason, on both attempts, and keeps every recording", () => {
    const h1 = H(markRetake(hist([30, 20]), 2, "RETAKE_CAPTURE", BY));
    const h2 = H(appendAttempt(h1, a(36), 3));
    expect(h2).toHaveLength(3); // nothing is deleted: a separate video for each attempt (C23)
    expect(h2[1].audit).toContainEqual(
      expect.objectContaining({
        code: "AUDIT_RETAKE",
        params: expect.objectContaining({ n: 2, why: "RETAKE_CAPTURE" }),
      }),
    );
    expect(h2[2].audit).toContainEqual(
      expect.objectContaining({
        code: "AUDIT_REPLACES",
        params: expect.objectContaining({ n: 3, replaces: 2, why: "RETAKE_CAPTURE" }),
      }),
    );
    expect(h2[1].retake).toEqual({ code: "RETAKE_CAPTURE", atMs: 1000, by: "Coach" });
  });
  it("replaces the earliest set-aside attempt that has no replacement yet", () => {
    let h = hist([30, 20, 25]);
    h = H(markRetake(h, 1, "RETAKE_OTHER", BY));
    h = H(markRetake(h, 2, "RETAKE_OTHER", BY));
    h = H(appendAttempt(h, a(33), 3));
    h = H(appendAttempt(h, a(34), 3));
    expect(h[3].replaces).toBe(1);
    expect(h[4].replaces).toBe(2);
  });
  it("a retake needs one of the listed reasons", () => {
    expect(markRetake(hist([30]), 1, /** @type {any} */ ("because"), BY)).toEqual({
      ok: false,
      code: "RETAKE_BAD_REASON",
    });
    expect(markRetake(hist([30]), 1, /** @type {any} */ (""), BY)).toEqual({ ok: false, code: "RETAKE_BAD_REASON" });
  });
  it("cannot set aside an attempt that does not exist, or one already set aside", () => {
    expect(markRetake(hist([30]), 2, "RETAKE_OTHER", BY)).toEqual({ ok: false, code: "RETAKE_NO_ATTEMPT" });
    expect(markRetake(hist([30]), 0, "RETAKE_OTHER", BY)).toEqual({ ok: false, code: "RETAKE_NO_ATTEMPT" });
    const h = H(markRetake(hist([30]), 1, "RETAKE_OTHER", BY));
    expect(markRetake(h, 1, "RETAKE_OTHER", BY)).toEqual({ ok: false, code: "RETAKE_ALREADY" });
  });
  it("does not change the history it was given", () => {
    const h = hist([30, 31]);
    const copy = JSON.stringify(h);
    markRetake(h, 1, "RETAKE_OTHER", BY);
    appendAttempt(h, a(40), 3);
    expect(JSON.stringify(h)).toBe(copy);
  });
});

describe("the result stored for the cell", () => {
  it("is the best counted attempt with the whole history beside it", () => {
    const h = hist([30, 41, 38, 50]);
    const r = present(cellResult("vertical_jump", h, 3));
    expect(r.value).toBe(41);
    expect(r.attemptsHistory).toBe(h);
  });
  it("is the latest counted attempt when none is valid (a rejection is shown, with its reason)", () => {
    const rej = a(null, { reasons: [{ code: "VJ_RUNUP" }], rejectKind: "foul" });
    const r = present(cellResult("vertical_jump", [rej], 3));
    expect(r.valid).toBe(false);
    expect(present(r.reasons)[0].code).toBe("VJ_RUNUP");
  });
  it("is null with no attempt", () => {
    expect(cellResult("height", [], 1)).toBeNull();
  });
  it("after a retake with no replacement yet is a rejection with the reason RETAKE_PENDING, never the set-aside value (non-green carries a code)", () => {
    const h = H(markRetake(hist([30]), 1, "RETAKE_INTERRUPTED", BY));
    const r = present(cellResult("height", h, 1));
    expect(r.valid).toBe(false);
    expect(r.value).toBeNull();
    expect(r.confidence).toBe("RED");
    expect(present(r.reasons).map(x => x.code)).toEqual(["RETAKE_PENDING"]);
    expect(r.retakePending).toBe(true);
  });
});

describe("old stored results (made before the attempt limit): nothing is changed silently", () => {
  const key = "1:vertical_jump";
  it("leaves a cell with no more than N counted attempts exactly as it was (the same object)", () => {
    const r = { valid: true, value: 41, attemptsHistory: hist([30, 41, 38]) };
    const out = recountResults({ [key]: r }, () => 3);
    expect(out.results[key]).toBe(r);
    expect(out.changes).toEqual([]);
  });
  it("a cell whose best was a fourth attempt is recounted from the first N, capped at amber, with the old value in the reason", () => {
    const h = hist([30, 41, 38, 55]);
    const r = { ...a(55), attemptsHistory: h };
    const out = recountResults({ [key]: r }, () => 3);
    const c = present(out.results[key]);
    expect(c.value).toBe(41);
    expect(c.confidence).toBe("AMBER");
    expect(c.reasons).toContainEqual({
      code: "ATTEMPTS_LEGACY_RECOUNT",
      params: { recorded: 4, permitted: 3, was: 55, now: 41 },
    });
    expect(c.attemptsHistory).toBe(h); // the history is kept whole
    expect(out.changes).toEqual([{ key, recorded: 4, permitted: 3, was: 55, now: 41, changed: true }]);
  });
  it("lists a cell whose extra attempts did not change the score, and leaves its result alone", () => {
    const r = { ...a(41), attemptsHistory: hist([30, 41, 38, 40]) };
    const out = recountResults({ [key]: r }, () => 3);
    expect(out.results[key]).toBe(r);
    expect(out.changes).toEqual([{ key, recorded: 4, permitted: 3, was: 41, now: 41, changed: false }]);
  });
  it("is stable: recounting twice changes nothing the second time", () => {
    const first = recountResults({ [key]: { ...a(55), attemptsHistory: hist([30, 41, 38, 55]) } }, () => 3);
    const second = recountResults(first.results, () => 3);
    expect(second.results[key]).toBe(first.results[key]);
  });
  it("skips a cell whose athlete or test is unknown (permitted is null) and a cell with no history", () => {
    const r = { ...a(55), attemptsHistory: hist([1, 2, 3, 55]) },
      s = a(7);
    const out = recountResults({ x: r, y: s }, () => null);
    expect(out.results.x).toBe(r);
    expect(out.results.y).toBe(s);
    expect(out.changes).toEqual([]);
  });
});

describe("properties", () => {
  const testKeys = ["vertical_jump", "sprint_30m", "sit_ups", "height"];
  const values = fc.array(fc.option(fc.double({ min: 0, max: 500, noNaN: true }), { nil: null }), {
    minLength: 0,
    maxLength: 8,
  });
  it("the counted attempts are never more than N, and are a prefix of the not-set-aside attempts (property)", () => {
    fc.assert(
      fc.property(values, fc.integer({ min: 1, max: 4 }), fc.array(fc.nat(7), { maxLength: 4 }), (vs, N, marks) => {
        let h = hist(vs);
        for (const m of marks) {
          const r = markRetake(h, m + 1, "RETAKE_OTHER", BY);
          if (r.ok) h = r.history;
        }
        const v = attemptsView(h, N);
        const live = h.filter(x => !x.retake);
        return (
          v.counted.length === Math.min(N, live.length) &&
          v.counted.every((x, i) => x === live[i]) &&
          v.slotsUsed === v.counted.length
        );
      }),
      { numRuns: 200 },
    );
  });
  it("the score is never beaten by a counted attempt, and never taken from beyond N or from a set-aside attempt (property)", () => {
    fc.assert(
      fc.property(fc.constantFrom(...testKeys), values, fc.integer({ min: 1, max: 4 }), (k, vs, N) => {
        const h = hist(vs);
        const b = bestOfPermitted(k, h, N);
        const first = h.slice(0, N);
        const expected = bestAttempt(k, first);
        return b === expected;
      }),
      { numRuns: 200 },
    );
  });
  it("appendAttempt succeeds exactly when a slot is free, and then adds one entry (property)", () => {
    fc.assert(
      fc.property(values, fc.integer({ min: 1, max: 4 }), (vs, N) => {
        const h = hist(vs),
          free = attemptsView(h, N).canRecord,
          r = appendAttempt(h, a(1), N);
        return (
          r.ok === free &&
          (!r.ok || (r.history.length === h.length + 1 && r.history.slice(0, h.length).every((x, i) => x === h[i])))
        );
      }),
      { numRuns: 200 },
    );
  });
  it("refuses a nonsense permitted count instead of guessing", () => {
    for (const bad of [0, -1, 1.5, NaN, undefined])
      expect(() => attemptsView([], /** @type {any} */ (bad))).toThrow(/permitted/);
  });
});

describe("owner decision 8 Dec: technical rejections do not use an attempt, athlete fouls do", () => {
  const tech = () => a(null, { reasons: [{ code: "PHONE_NOT_STEADY" }], rejectKind: "nothing" });
  const foul = () => a(null, { reasons: [{ code: "SITUP_NEVER_FLAT" }], rejectKind: "foul" });
  it("Sit-ups (one trial): after a technical rejection the athlete can be recorded again", () => {
    const v = attemptsView([tech()], 1);
    expect(v.canRecord).toBe(true);
    expect(v.slotsUsed).toBe(0);
    expect(v.entries[0].status).toBe("technical");
  });
  it("Sit-ups (one trial): after an athlete foul the trial is used", () => {
    const v = attemptsView([foul()], 1);
    expect(v.canRecord).toBe(false);
    expect(v.entries[0].status).toBe("counted");
  });
  it("a technical rejection between two good attempts leaves the numbering and the slots right", () => {
    const v = attemptsView([a(30), tech(), a(33), a(31)], 3);
    expect(v.entries.map(e => e.status)).toEqual(["counted", "technical", "counted", "counted"]);
    expect(v.slotsUsed).toBe(3);
    expect(v.canRecord).toBe(false);
  });
  it("an unknown rejection code uses an attempt (fail closed)", () => {
    expect(attemptsView([a(null, { reasons: [{ code: "SOME_NEW_CODE" }] })], 1).canRecord).toBe(false);
  });
  it("a recorded attempt can be appended after any number of technical rejections", () => {
    let h = /** @type {Attempt[]} */ ([]);
    for (let i = 0; i < 5; i++) h = H(appendAttempt(h, tech(), 1));
    expect(appendAttempt(h, a(20), 1).ok).toBe(true);
  });
  it("a technical attempt is kept, with its video, and is shown as the result when nothing else exists", () => {
    const r = present(cellResult("sit_ups", [tech()], 1));
    expect(r.valid).toBe(false);
    expect(present(r.reasons)[0].code).toBe("PHONE_NOT_STEADY");
    expect(r.retakePending).toBeUndefined();
  });
  it("slots used = attempts that are valid or athlete fouls and were not set aside (property)", () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom("ok", "tech", "foul", "retaken"), { maxLength: 8 }),
        fc.integer({ min: 1, max: 4 }),
        (kinds, N) => {
          const h = kinds.map(k =>
            k === "ok"
              ? a(10)
              : k === "tech"
                ? tech()
                : k === "foul"
                  ? foul()
                  : a(10, { retake: { code: "RETAKE_OTHER", atMs: 1, by: "" } }),
          );
          const want = Math.min(N, kinds.filter(k => k === "ok" || k === "foul").length);
          return attemptsView(h, N).slotsUsed === want;
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe('owner decision 8 Dec: Height and Weight: "the LATEST value stands", no retake reason needed, every earlier value stays', () => {
  it("any number of readings may be recorded", () => {
    let h = /** @type {Attempt[]} */ ([]);
    for (let i = 0; i < 6; i++) h = H(appendAttempt(h, a(170 + i), Infinity));
    expect(h).toHaveLength(6);
    expect(attemptsView(h, Infinity).canRecord).toBe(true);
  });
  it("the latest valid reading is the result; every earlier one is kept and marked superseded", () => {
    const h = [a(171.2, { atMs: 1 }), a(170.4, { atMs: 2 }), a(172.0, { atMs: 3 })];
    const v = attemptsView(h, Infinity);
    expect(v.entries.map(e => e.status)).toEqual(["superseded", "superseded", "counted"]);
    expect(v.entries[0].replacedBy).toBe(3);
    const r = present(cellResult("height", h, Infinity));
    expect(r.value).toBe(172.0);
    expect(r.attemptsHistory).toBe(h);
    expect(h.map(x => x.value)).toEqual([171.2, 170.4, 172.0]); // nothing is changed or removed
  });
  it("Weight: the latest value stands, not the highest", () => {
    const r = present(cellResult("weight", [a(52), a(50)], Infinity));
    expect(r.value).toBe(50);
  });
  it("a later reading that was rejected does not remove the earlier valid one", () => {
    const h = [a(150), a(null, { reasons: [{ code: "HEIGHT_UNSTEADY" }] })];
    expect(present(cellResult("height", h, Infinity)).value).toBe(150);
  });
  it("old stored Height or Weight with several values: the latest stands and nothing is recounted", () => {
    const r = { ...a(172.0), attemptsHistory: [a(171.2), a(170.4), a(172.0)] };
    const out = recountResults({ "1:height": r }, () => Infinity);
    expect(out.results["1:height"]).toBe(r);
    expect(out.changes).toEqual([]);
  });
  it("a retake still works for Height and Weight (never needed): a set-aside reading does not count", () => {
    const h = H(markRetake([a(150, { atMs: 1 }), a(160, { atMs: 2 })], 2, "RETAKE_ENTRY", BY));
    expect(present(cellResult("height", h, Infinity)).value).toBe(150);
  });
});

describe("what is left of the recount of old results (owner decision 8 Dec)", () => {
  it("attempts that were technical rejections no longer use an attempt, so a cell with them is not recounted", () => {
    const tech = a(null, { reasons: [{ code: "PHONE_NOT_STEADY" }] });
    const r = { ...a(30), attemptsHistory: [tech, tech, tech, a(30)] };
    const out = recountResults({ "1:sit_ups": r }, () => 1);
    expect(out.results["1:sit_ups"]).toBe(r);
    expect(out.changes).toEqual([]);
  });
  it("a cell with more valid or fouled attempts than permitted is still recounted from the first N (the rule still applies to counted attempts)", () => {
    const r = { ...a(55), attemptsHistory: [a(30), a(41), a(38), a(55)] };
    expect(recountResults({ "1:vertical_jump": r }, () => 3).changes).toHaveLength(1);
  });
});

describe("a retake followed by a technical re-recording (senior review, MAJOR 1)", () => {
  const tech = () => a(null, { reasons: [{ code: "PHONE_NOT_STEADY" }] });
  it("only an attempt that uses an attempt replaces the set-aside one: the technical recording does not take the link", () => {
    let h = H(markRetake([a(30)], 1, "RETAKE_INTERRUPTED", BY));
    h = H(appendAttempt(h, tech(), 1));
    expect(h[1].replaces).toBeUndefined();
    expect(attemptsView(h, 1).awaiting).toBe(1); // still waiting for a counted replacement
    h = H(appendAttempt(h, a(33), 1));
    expect(h[2].replaces).toBe(1);
    expect(h[2].audit).toContainEqual(
      expect.objectContaining({
        code: "AUDIT_REPLACES",
        params: expect.objectContaining({ n: 3, replaces: 1, why: "RETAKE_INTERRUPTED" }),
      }),
    );
    const v = attemptsView(h, 1);
    expect(v.entries.map(e => [e.status, e.replacedBy, e.replaces])).toEqual([
      ["retaken", 3, null],
      ["technical", null, null],
      ["counted", null, 1],
    ]);
    expect(v.awaiting).toBeNull();
  });
  it("a technical attempt that carries a replaces link (made by an earlier build) never becomes the replacement", () => {
    const h = [
      a(30, { retake: { code: "RETAKE_OTHER", atMs: 1, by: "" } }),
      a(null, { reasons: [{ code: "PHONE_NOT_STEADY" }], replaces: 1 }),
      a(33, { replaces: 1 }),
    ];
    expect(attemptsView(h, 1).entries[0].replacedBy).toBe(3);
  });
  it("two set-aside attempts and technical recordings between: each counted replacement names its own (property of the order)", () => {
    let h = H(markRetake(hist([30, 31]), 1, "RETAKE_OTHER", BY));
    h = H(markRetake(h, 2, "RETAKE_OTHER", BY));
    h = H(appendAttempt(h, tech(), 2));
    h = H(appendAttempt(h, a(40), 2));
    h = H(appendAttempt(h, tech(), 2));
    h = H(appendAttempt(h, a(41), 2));
    expect(h.map(x => x.replaces)).toEqual([undefined, undefined, undefined, 1, undefined, 2]);
  });
});

describe("markRetake only on an attempt that used an attempt (senior review, NIT 1)", () => {
  it("refuses a technical rejection: it used no attempt, so there is nothing to give back", () => {
    expect(markRetake([a(null, { reasons: [{ code: "PHONE_NOT_STEADY" }] })], 1, "RETAKE_OTHER", BY)).toEqual({
      ok: false,
      code: "RETAKE_TECHNICAL",
    });
  });
});

describe("the photo of a Weight reading (senior review, MINOR 6)", () => {
  const photo = { key: "p:1:weight:1", sizeBytes: 5000 };
  it("is carried to a new reading only when the number is the same", () => {
    expect(photoForReading(photo, 52, 52)).toBe(photo);
    expect(photoForReading(photo, 52, 51)).toBeUndefined();
  });
  it("there is nothing to carry without an earlier photo or value", () => {
    expect(photoForReading(undefined, 52, 52)).toBeUndefined();
    expect(photoForReading(photo, null, 52)).toBeUndefined();
  });
});
