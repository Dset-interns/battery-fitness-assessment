// The permitted attempts per test, from the KHOJ handbook "Description of Tests" (Nov 2026) and ruling C22/C23. Each
// test name quotes the clause.
import { describe, it, expect } from "vitest";
import { rulesFor, permittedAttempts } from "@src/protocol/profiles.js";
import { rules } from "@src/protocol/active.js";
import { RETAKE_REASON_CODES, isRetakeReason, RETAKE_RULING } from "@src/protocol/retake.js";
import { CATALOGUE } from "@src/scoring/reasons.js";

const khoj = rulesFor("KHOJ_2026", { age: 15, gender: "M" });
const n = (/** @type {string} */ k) => permittedAttempts(khoj, k);

describe("attempts per test under KHOJ_2026 (the table in docs/history/reviews/attempts/01-developer.md)", () => {
  it('KHOJ Test 3: "The athlete is allowed three attempts" (Sit and Reach)', () => {
    expect(n("sit_and_reach")).toEqual({ count: 3, exact: true });
  });
  it('KHOJ Test 4: "The athlete is permitted three attempts" (Vertical Jump)', () => {
    expect(n("vertical_jump")).toEqual({ count: 3, exact: true });
  });
  it('KHOJ Test 5: "Three attempts are allowed" (Standing Broad Jump)', () => {
    expect(n("broad_jump")).toEqual({ count: 3, exact: true });
  });
  it('KHOJ Test 6: "Each athlete will be given three attempts" (Medicine Ball)', () => {
    expect(n("medicine_ball_throw")).toEqual({ count: 3, exact: true });
  });
  it('KHOJ Test 7: "Two trials are allowed" (30 m Run)', () => {
    expect(n("sprint_30m")).toEqual({ count: 2, exact: true });
  });
  it('KHOJ Test 8 and ruling C22: "One attempt will be given" (4x10 m Shuttle)', () => {
    expect(n("shuttle_run")).toEqual({ count: 1, exact: true });
  });
  it('KHOJ Test 9: "Only one trial shall be allowed unless the tester believes the athlete has not had a fair opportunity" (Sit-ups)', () => {
    expect(n("sit_ups")).toEqual({ count: 1, exact: true });
  });
  it('KHOJ Test 10: "Only one attempt is allowed for each athlete" (800 m)', () => {
    expect(n("endurance_run")).toEqual({ count: 1, exact: true });
  });
  it("owner decision 8 Dec (Concept Note 5.1 re-measurement, 5.2 fewer entry errors): Height and Weight have no limit, the LATEST value stands", () => {
    expect(n("height")).toEqual({ count: Infinity, exact: true, latest: true });
    expect(n("weight")).toEqual({ count: Infinity, exact: true, latest: true });
    for (const k of [
      "sit_and_reach",
      "vertical_jump",
      "broad_jump",
      "medicine_ball_throw",
      "sprint_30m",
      "shuttle_run",
      "sit_ups",
      "endurance_run",
    ])
      expect(n(k).latest, k).toBeUndefined();
  });
  it("KHOJ gives no number for Height and Weight: listed as unverified, with the owner's decision", () => {
    expect(khoj.unverified.join(" ")).toMatch(/height, weight/);
    expect(khoj.unverified.join(" ")).toMatch(/latest/);
  });
  it("Medicine Ball stays at three attempts (owner decision 8 Dec); the organiser question stays open in docs/requirements/ORGANISER_QUESTIONS.md", async () => {
    expect(n("medicine_ball_throw").count).toBe(3);
    const q = (await import("node:fs")).readFileSync(
      new URL("../../../docs/requirements/ORGANISER_QUESTIONS.md", import.meta.url),
      "utf8",
    );
    expect(q).toMatch(/How many medicine-ball attempts/);
  });
  it("the active profile is the one the page asks (no count of its own in the page)", () => {
    expect(rules({ age: 15, gender: "M" }).attempts).toEqual(khoj.attempts);
  });
});

describe('ruling C23: "It will be upto the assessor if they want to retake an attempt"', () => {
  it("has a short fixed list of reasons for the assessor to pick, each with English and Hindi text in the catalogue", () => {
    expect(RETAKE_REASON_CODES.length).toBeGreaterThanOrEqual(4);
    for (const c of RETAKE_REASON_CODES) {
      expect(isRetakeReason(c)).toBe(true);
      expect(CATALOGUE[c], c).toBeDefined();
    }
  });
  it("accepts nothing outside the list", () => {
    for (const c of ["", "RETAKE", "SHORT_CLIP", undefined, null, 3])
      expect(isRetakeReason(/** @type {any} */ (c))).toBe(false);
  });
  it("cites the ruling and the handbook sentence it rests on", () => {
    expect(RETAKE_RULING).toMatch(/C23/);
    expect(RETAKE_RULING).toMatch(/fair opportunity/);
  });
});
