// Stored results of schema 1 (display text in `method` and `audit`) become schema 2 (codes and numbers):
// representative old records,
// each written the way the earlier versions wrote them.
import { appText, read } from "../../helpers/source.js";
import { describe, it, expect } from "vitest";
import {
  migrateResult,
  migrateState,
  isStructured,
  legacyBackupDecision,
  RESULT_SCHEMA,
  LEGACY_BACKUP_KEY,
  LEGACY_BACKUP_MAX_CHARS,
} from "@src/storage/migrate.js";
import { renderMethod } from "@src/scoring/reasons.js";
import { syncAttemptText, englishMethodLine } from "@src/report/syncText.js";

/** @param {any} r @returns {string[]} */
const codes = r => r.reasons.map((/** @type {any} */ x) => x.code);

describe("migrateState", () => {
  const old = (/** @type {string} */ method) => ({
    valid: true,
    value: 5.1,
    unit: "s",
    confidence: "GREEN",
    method,
    audit: [],
  });
  const M = "AI motion timing · first movement → torso at the finish line · 33 ms per frame";
  it("migrates every result and every attempt in its history, sets the schema, and does not change its argument", () => {
    const st = {
      lang: "en",
      results: {
        "1:sprint_30m": {
          ...old(M),
          attemptsHistory: [
            old(M),
            {
              ...old(
                "AI motion timing · first movement → motion centre at the finish line (torso not read) · 33 ms per frame",
              ),
              confidence: "AMBER",
            },
          ],
        },
        "1:weight": old("Assessor Protocol Entry"),
      },
    };
    const copy = JSON.stringify(st);
    const out = migrateState(st);
    expect(JSON.stringify(st)).toBe(copy);
    expect(out.resultSchema).toBe(RESULT_SCHEMA);
    expect(out.lang).toBe("en");
    const r = out.results["1:sprint_30m"];
    expect(r.method.code).toBe("METHOD_SPRINT_TORSO");
    expect(r.attemptsHistory.map((/** @type {any} */ a) => a.method.code)).toEqual([
      "METHOD_SPRINT_TORSO",
      "METHOD_SPRINT_MOTION",
    ]);
    expect(r.attemptsHistory[1].reasons.length).toBeGreaterThan(0);
    expect(out.results["1:weight"].method.code).toBe("METHOD_MANUAL_ENTRY");
    expect(renderMethod(r.method, "hi")).toContain("AI");
  });
  it("leaves a state that is already at the current schema alone, and a missing state as it is", () => {
    const st = { resultSchema: RESULT_SCHEMA, results: { a: old("text that stays") } };
    expect(migrateState(st)).toBe(st);
    expect(migrateState(null)).toBeNull();
    expect(migrateState({})).toEqual({ results: {}, resultSchema: RESULT_SCHEMA });
  });
  it("runs once: migrating the output again changes nothing", () => {
    const once = migrateState({ results: { a: old(M) } });
    expect(migrateState(once)).toBe(once);
  });
});

describe("what the sync sends for the words of an attempt", () => {
  const attempt = {
    valid: true,
    value: 30.7,
    unit: "cm",
    confidence: "AMBER",
    method: { code: "METHOD_VJUMP", params: { jumpCm: 30.7, ankleCm: 30.2, flightMs: 500 } },
    reasons: [
      { code: "NO_TAPE_REFERENCE_AGE", params: { cm: 165 } },
      { code: "SHORT_CLIP", params: { seconds: 8, minSec: 15 } },
    ],
    audit: [
      {
        code: "AUDIT_JUMP",
        params: { n: 1, jumpCm: 30.7, ankleCm: 30.2, hipCm: 29, shCm: 29, flightMs: 500 },
        valid: true,
      },
      { code: "REP_FOUL", params: { n: 2, rule: "2a", fouls: ["FOUL_2A"] }, valid: false, rule: "2a" },
    ],
  };
  it("keeps the old fields in English (method as one line, audit with label and detail) and adds the codes beside them", () => {
    const t = syncAttemptText(attempt);
    expect(t.method).toBe(
      "AI Reach Jump · jump reach − standing reach 30.7 cm · Ankle lift 30.2 cm · Flight 500 ms · No scale reference in the frame: the scale comes from the height for the athlete's age, 165 cm (Height not measured yet), so the result is amber · Short clip: 8.00 s recorded, under the 15 s minimum, so the result is capped at amber",
    );
    expect(t.audit[0]).toMatchObject({ label: "Jump #1", valid: true, code: "AUDIT_JUMP", params: { n: 1 } });
    expect(t.audit[0].detail).toMatch(/^Jump #1: 30\.7 cm/);
    expect(t.audit[1]).toMatchObject({ label: "Rep #2", rule: "2a", valid: false });
    expect(t.reasons).toEqual([
      { code: "NO_TAPE_REFERENCE_AGE", params: { cm: 165 } },
      { code: "SHORT_CLIP", params: { seconds: 8, minSec: 15 } },
    ]);
  });
  it("is English whatever the language of the screen, and never more than the 20 reasons the server takes", () => {
    expect(
      syncAttemptText({ ...attempt, reasons: Array.from({ length: 30 }, () => ({ code: "LAPS_UNEVEN" })) }).reasons,
    ).toHaveLength(20);
    expect(JSON.stringify(syncAttemptText(attempt))).not.toMatch(/[ऀ-ॿ]/);
  });
  it("a rejection sends its reason as the method line; an older record sends its own words", () => {
    expect(englishMethodLine({ valid: false, method: null, reasons: [{ code: "NO_START" }] })).toMatch(
      /^Start not detected/,
    );
    const legacy = migrateResult({
      valid: true,
      value: 1,
      unit: "cm",
      confidence: "AMBER",
      method: "from a very old build",
      audit: [{ label: "Odd", detail: "d", valid: true }],
    });
    const t = syncAttemptText(legacy);
    expect(t.method).toBe("from a very old build");
    expect(t.audit).toEqual([{ label: "Odd", detail: "d", valid: true }]);
  });
});

// ---- m1: one odd record never stops the start-up ----
describe("migrateState: a record that cannot be read is kept, marked and reported", () => {
  const odd = {
    valid: true,
    value: 5,
    unit: "cm",
    confidence: "AMBER",
    method: "Assessor Protocol Entry",
    audit: [null],
  };
  it("audit [null]: migrateResult itself throws; migrateState keeps the record, marks it legacy, adds LEGACY_TEXT and reports the key", () => {
    expect(() => migrateResult(odd)).toThrow();
    /** @type {Array<{key: string, message: string}>} */ const seen = [];
    const out = migrateState(
      {
        results: {
          "1:height": odd,
          "2:height": {
            valid: true,
            value: 1,
            unit: "cm",
            confidence: "GREEN",
            method: "Assessor Protocol Entry",
            audit: [],
          },
        },
      },
      e => seen.push(e),
    );
    expect(seen.map(e => e.key)).toEqual(["1:height"]);
    expect(seen[0].message).toMatch(/\S/);
    const r = out.results["1:height"];
    expect([r.value, r.confidence, r.legacy.error, r.legacy.method, r.method, r.audit]).toEqual([
      5,
      "AMBER",
      true,
      "Assessor Protocol Entry",
      { code: "LEGACY_TEXT" },
      [],
    ]);
    expect(codes(r)).toEqual(["LEGACY_TEXT"]);
    expect(r.legacy.audit).toBeUndefined(); // a null holds nothing
    expect(isStructured(r)).toBe(true);
    expect(out.results["2:height"].reasons).toEqual([]); // the next record is migrated as usual
    expect(out.resultSchema).toBe(RESULT_SCHEMA);
    expect(() => syncAttemptText(r)).not.toThrow();
    expect(renderMethod(r.method, "en")).toBeTruthy();
  });
  it("a green record that cannot be read stays green with no reason; a rejection keeps its RED and its kind", () => {
    const green = migrateState({ results: { a: { ...odd, confidence: "GREEN" } } }).results.a;
    expect([green.confidence, green.reasons, green.legacy.error]).toEqual(["GREEN", [], true]);
    const red = migrateState({
      results: {
        a: { valid: false, value: null, unit: "cm", confidence: "RED", rejectKind: "foul", method: "x", audit: [null] },
      },
    }).results.a;
    expect([red.confidence, red.rejectKind, red.method, codes(red)]).toEqual(["RED", "foul", null, ["LEGACY_TEXT"]]);
  });
  it("attemptsHistory [null] and a history entry that throws: the entry is kept, the others are migrated, each failure is reported with its place", () => {
    /** @type {Array<{key: string}>} */ const seen = [];
    const good = {
      valid: true,
      value: 3,
      unit: "cm",
      confidence: "GREEN",
      method: "Assessor Protocol Entry",
      audit: [],
    };
    const st = migrateState({ results: { k: { ...good, attemptsHistory: [null, odd, good] } } }, e => seen.push(e));
    const h = st.results.k.attemptsHistory;
    expect(h[0]).toBeNull();
    expect([h[1].legacy.error, h[2].method]).toEqual([true, { code: "METHOD_MANUAL_ENTRY" }]);
    expect(seen.map(e => e.key)).toEqual(["k#1"]);
    expect(migrateState({ results: { k: { ...good, attemptsHistory: [null] } } }).results.k.attemptsHistory).toEqual([
      null,
    ]);
  });
  it("a result that is not an object (results: { k: 5 }), a missing results, and no callback at all, do not throw", () => {
    expect(migrateState({ results: { k: 5 } }).results).toEqual({ k: 5 });
    expect(migrateState({}).results).toEqual({});
    expect(migrateState({ results: "x" }).results).toEqual({});
    expect(() => migrateState({ results: { a: odd } })).not.toThrow();
    expect(migrateState(null)).toBeNull();
  });
  it("the page logs the failure as MIGRATE_RESULT_FAILED, with the key and the message", () => {
    const page = appText();
    expect(page).toMatch(/migrateState\(parsedSaved, e => logEvent\("error", "MIGRATE_RESULT_FAILED", e\)\)/);
  });
});

// ---- m2: a copy of the old state, before the first save of the migrated one ----
describe("the copy of the old state", () => {
  const old = {
    lang: "en",
    results: { a: { valid: true, value: 1, unit: "cm", confidence: "GREEN", method: "x", audit: [] } },
  };
  it("is kept for a state of schema 1, not for one that is already schema 2, not for nothing", () => {
    expect(legacyBackupDecision(JSON.stringify(old), old)).toBe("keep");
    expect(
      legacyBackupDecision(JSON.stringify({ ...old, resultSchema: RESULT_SCHEMA }), {
        ...old,
        resultSchema: RESULT_SCHEMA,
      }),
    ).toBe("not-needed");
    expect(legacyBackupDecision(null, null)).toBe("not-needed");
    expect(legacyBackupDecision("", null)).toBe("not-needed");
  });
  it("is limited in size: exactly the limit is kept, one more character is not", () => {
    expect(legacyBackupDecision("x".repeat(LEGACY_BACKUP_MAX_CHARS), old)).toBe("keep");
    expect(legacyBackupDecision("x".repeat(LEGACY_BACKUP_MAX_CHARS + 1), old)).toBe("too-large");
  });
  it("the page writes it before anything saves the migrated state, and logs when it is skipped or refused", () => {
    const page = appText();
    const at = (/** @type {string} */ s) => page.indexOf(s);
    expect(at("localStorage.setItem(LEGACY_BACKUP_KEY, rawSaved)")).toBeGreaterThan(0);
    // It stands in state.js, before the state is made; the only place that saves (save.js) needs that state first.
    const made = read("web/src/app/state.js");
    expect(made.indexOf("localStorage.setItem(LEGACY_BACKUP_KEY")).toBeLessThan(made.indexOf("export const state ="));
    expect(made).not.toMatch(/import .*save\.js/);
    expect(read("web/src/app/save.js")).toMatch(/import \{ state \} from "\.\/state\.js"/);
    expect(page).toContain('logEvent("warn", "MIGRATE_BACKUP_SKIPPED"');
    expect(page).toContain('logEvent("warn", "MIGRATE_BACKUP_FAILED"');
    expect(LEGACY_BACKUP_KEY).not.toBe("sai_ios_state_v5");
  });
});
