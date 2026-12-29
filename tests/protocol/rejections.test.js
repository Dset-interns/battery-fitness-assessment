// Which rejections use up an attempt (owner decision of 8 Dec 2026, J-A2; KHOJ Test 9 "unless the tester believes the
// athlete has not had a fair opportunity").
// A technical rejection (phone moved, athlete not in frame, lines not set, recording too short, no usable frames)
// does NOT use an attempt; an athlete's rule foul
// (knees bent, stepped back, run-up, no hold, ...) DOES. The classification is by reason code, in
// src/protocol/rejections.js, not the assessor's choice.
import { describe, it, expect } from "vitest";
import { REJECTION_CLASS, rejectionClass, attemptUsesSlot, UNKNOWN_REJECTION_CLASS } from "@src/protocol/rejections.js";
import { CATALOGUE, isFoulCode } from "@src/scoring/reasons.js";

const rejectCodes = Object.entries(CATALOGUE)
  .filter(([, e]) => e.kind === "reject")
  .map(([c]) => c);

describe('owner decision 8 Dec: "Technical rejections ... do NOT use an attempt"', () => {
  it("phone moved is technical", () => {
    for (const c of ["PHONE_NOT_STEADY", "VJ_PHONE_MOVED", "GATE_PHONE_MOVED_MARK", "GATE_WALL_MARK_MOVED"])
      expect(rejectionClass(c).class, c).toBe("technical");
  });
  it("athlete not in frame (or someone else in it) is technical", () => {
    for (const c of [
      "GATE_NO_PERSON",
      "GATE_STEP_INTO_VIEW_BODY",
      "GATE_MULTIPLE_PEOPLE",
      "GATE_FEET_CUT_OFF",
      "GATE_HEAD_CUT_OFF",
      "BALL_NOT_SEEN",
    ])
      expect(rejectionClass(c).class, c).toBe("technical");
  });
  it("a changed scene or lighting is technical", () => {
    expect(rejectionClass("SCENE_CHANGED").class).toBe("technical");
  });
  it("lines not set is technical", () => {
    for (const c of ["LINES_NOT_SET_SPRINT", "LINES_NOT_SET_SHUTTLE", "LINES_NOT_SET_BALL", "LINES_NOT_SET_RUN"])
      expect(rejectionClass(c).class, c).toBe("technical");
  });
  it("a recording that was too short, or had no usable frames, is technical", () => {
    for (const c of [
      "RECORDING_TOO_SHORT_SPRINT",
      "RECORDING_TOO_SHORT_RUN",
      "SITUP_NO_FRAMES",
      "POSTURE_NOT_DETECTED",
    ])
      expect(rejectionClass(c).class, c).toBe("technical");
  });
});

describe('owner decision 8 Dec: "Athlete fouls (knees bent, stepped back, run-up, no hold, etc.) DO" use an attempt', () => {
  it("the named fouls", () => {
    for (const c of ["SITREACH_KNEES", "BJ_STEPPED_BACK", "VJ_RUNUP", "SITREACH_HOLD_NOT_HELD"])
      expect(rejectionClass(c).class, c).toBe("athlete_foul");
  });
  it("a jump the app could not read (its own estimate of a step toward the camera, no standing reach seen) takes no attempt; the run-up does (owner decision 27 Dec 2026)", () => {
    for (const c of ["VJ_MOVED_TOWARD_CAMERA", "VJ_NO_STANDING_REACH"]) {
      expect(rejectionClass(c).class, c).toBe("technical");
      expect(attemptUsesSlot({ valid: false, value: null, reasons: [{ code: c }] }), c).toBe(false);
    }
    expect(rejectionClass("VJ_RUNUP").class).toBe("athlete_foul");
  });
  it("every rule foul the catalogue marks as a foul is an athlete foul, and nothing else is (one table, one meaning)", () => {
    for (const c of rejectCodes) expect(rejectionClass(c).class === "athlete_foul", c).toBe(isFoulCode(c));
  });
});

describe("the table is complete and fail-closed", () => {
  it("classifies EVERY rejecting code of the catalogue (a new rejecting code without a class fails this test)", () => {
    const missing = rejectCodes.filter(c => !(c in REJECTION_CLASS));
    expect(
      missing,
      `unclassified rejecting codes: ${missing.join(", ")}. Add each to src/protocol/rejections.js`,
    ).toEqual([]);
  });
  it("names no code that the catalogue does not have", () => {
    for (const c of Object.keys(REJECTION_CLASS)) expect(CATALOGUE[c], c).toBeDefined();
  });
  it("uses only the two classes", () => {
    for (const [c, v] of Object.entries(REJECTION_CLASS)) expect(["technical", "athlete_foul"], c).toContain(v);
  });
  it("a code in neither list uses an attempt (fail closed) and says it is unknown", () => {
    expect(rejectionClass("SOME_NEW_CODE")).toEqual({ class: UNKNOWN_REJECTION_CLASS, known: false });
    expect(UNKNOWN_REJECTION_CLASS).toBe("athlete_foul");
    expect(rejectionClass(undefined).known).toBe(false);
  });
  it("is frozen", () => {
    expect(Object.isFrozen(REJECTION_CLASS)).toBe(true);
  });
});

describe("attemptUsesSlot: which recorded attempts use up one of the permitted attempts", () => {
  const rej = (/** @type {string|undefined} */ code) => ({
    valid: false,
    value: null,
    reasons: code ? [{ code }] : [],
  });
  it("a valid attempt uses one", () => {
    expect(attemptUsesSlot({ valid: true, value: 3 })).toBe(true);
  });
  it("a technical rejection does not", () => {
    expect(attemptUsesSlot(rej("PHONE_NOT_STEADY"))).toBe(false);
  });
  it("an athlete foul does", () => {
    expect(attemptUsesSlot(rej("VJ_RUNUP"))).toBe(true);
  });
  it("an unknown code does (fail closed)", () => {
    expect(attemptUsesSlot(rej("SOME_NEW_CODE"))).toBe(true);
  });
  it("a rejection with no reason at all does (fail closed)", () => {
    expect(attemptUsesSlot(rej(undefined))).toBe(true);
    expect(attemptUsesSlot({ valid: false })).toBe(true);
  });
  it("a record of an older version whose reason could not be read (LEGACY_TEXT) does (fail closed)", () => {
    expect(attemptUsesSlot(rej("LEGACY_TEXT"))).toBe(true);
  });
});
