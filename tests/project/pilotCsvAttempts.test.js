// The results file of a trial day: attempts, their limit, and the movement of the camera (src/report/pilotCsv.js).
import { appText } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import { resultRows, referenceRows, RESULT_COLUMNS } from "@src/report/pilotCsv.js";

const ATHS = [
  { id: 1733050000123, age: 16, gender: "M", name: "Never Exported", school: "Secret School", idNo: "SECRET-ID" },
  { id: 1733050000456, age: 11, gender: "F", name: "Other Name" },
];
/** @param {number|string} id @param {string} k */
const keyOf = (id, k) => `${id}|${k}`;
const input = {
  athletes: ATHS,
  cellKey: keyOf,
  permitted: () => 99,
  testKeys: ["height", "sit_ups", "sprint_30m"],
  sessionDate: "2026-12-05",
  profileId: "KHOJ_2026",
  build: "0.2.0 · 2026-11-30",
  results: {
    [keyOf(ATHS[0].id, "sit_ups")]: {
      valid: true,
      value: 22,
      attemptsHistory: [
        {
          valid: false,
          value: null,
          unit: "reps",
          confidence: "RED",
          method: null,
          reasons: [{ code: "SITUP_ALL_FOULED", params: { reps: 3 } }],
          meta: { fps: 30, frames: 900, usableFrames: 880, build: "0.2.0 · 2026-11-30" },
        },
        {
          valid: true,
          value: 22,
          unit: "reps",
          confidence: "AMBER",
          method: { code: "METHOD_SITUPS" },
          reasons: [
            { code: "KNEE_OVER", params: { kneeDeg: 95, limit: 90 } },
            { code: "SHORT_CLIP", params: { seconds: 20, minSec: 30 } },
          ],
          meta: { fps: 29, frames: 1500, usableFrames: 1490, goMs: 3500 },
        },
      ],
    },
    [keyOf(ATHS[1].id, "sprint_30m")]: {
      valid: true,
      value: 6.12,
      unit: "s",
      confidence: "GREEN",
      method: { code: "METHOD_SPRINT_TORSO" },
      reasons: [],
      meta: { fps: 30, frames: 300, usableFrames: 300 },
    },
  },
};

describe("round 3, R2-1: an old GREEN height made from an estimated or unknown head top is not exported as GREEN", () => {
  const green = (/** @type {string|null} */ vertex) => ({
    valid: true,
    value: 170.2,
    unit: "cm",
    confidence: "GREEN",
    method: { code: "METHOD_HEIGHT_TAPE", params: { h: 170.2, distM: 2.5, frames: 30 } },
    reasons: [],
    audit:
      vertex === null
        ? []
        : [
            {
              code: "AUDIT_HEIGHT",
              params: { h: 170.2, distM: 2.5, bodyPx: 630, cmPerPx: 0.27, vertex, spread: 1.2, build: "b" },
              valid: true,
            },
          ],
  });
  const rowsFor = (/** @type {any} */ r) => resultRows({ ...input, results: { [keyOf(ATHS[0].id, "height")]: r } });
  it("estimated, unknown or missing vertex source: AMBER with HEIGHT_VERTEX_ESTIMATED in the file, the value kept", () => {
    for (const v of ["joint_ratio_regression", "mask", null]) {
      const [row] = rowsFor(green(v));
      expect([row.confidence, row.reason_codes, row.app_value]).toEqual(["AMBER", "HEIGHT_VERTEX_ESTIMATED", 170.2]);
    }
  });
  it("a mask-measured green stays GREEN, and every attempt of a history is judged on its own audit", () => {
    expect(rowsFor(green("segmentation_mask"))[0].confidence).toBe("GREEN");
    const hist = rowsFor({
      ...green("segmentation_mask"),
      attemptsHistory: [green("joint_ratio_regression"), green("segmentation_mask")],
    });
    expect(hist.map(r => r.confidence)).toEqual(["AMBER", "GREEN"]);
  });
  it("another test's GREEN is not touched (no audit line is normal for a sprint)", () => {
    const [row] = resultRows(input).slice(-1);
    expect([row.test_key, row.confidence]).toEqual(["sprint_30m", "GREEN"]);
  });
});

describe("the results file and the attempt limit (KHOJ: best of the permitted attempts; C23: assessor's retake)", () => {
  const k = keyOf(ATHS[0].id, "vertical_jump");
  const att = (/** @type {number|null} */ v, /** @type {Record<string, unknown>} */ x = {}) => ({
    valid: v !== null,
    value: v,
    unit: "cm",
    confidence: "GREEN",
    reasons: [],
    method: null,
    ...x,
  });
  const hist = [
    att(30),
    att(41, { retake: { code: "RETAKE_CAPTURE", atMs: 1, by: "C" } }),
    att(35, { replaces: 2 }),
    att(36),
    att(50),
  ];
  const rows = resultRows({
    ...input,
    testKeys: ["vertical_jump"],
    results: { [k]: { valid: true, value: 36, attemptsHistory: hist } },
    permitted: () => 3,
  });
  it("says for every attempt whether it counted, was set aside by a retake, or was beyond the permitted number", () => {
    expect(rows.map(r => r.attempt_status)).toEqual(["counted", "retaken", "counted", "counted", "not_counted"]);
  });
  it("names the retake reason and the attempt a new one replaces", () => {
    expect([rows[1].retake_reason, rows[2].replaces_attempt, rows[0].retake_reason, rows[0].replaces_attempt]).toEqual([
      "RETAKE_CAPTURE",
      2,
      "",
      "",
    ]);
  });
  it("without a permitted count it refuses (fail closed): the status of an attempt cannot be told", () => {
    const noPermitted = /** @type {any} */ ({ ...input, permitted: undefined });
    expect(() =>
      resultRows({
        ...noPermitted,
        testKeys: ["vertical_jump"],
        results: { [k]: { valid: true, value: 36, attemptsHistory: hist } },
      }),
    ).toThrow(/permitted/);
    expect(() => referenceRows(noPermitted, {})).toThrow(/permitted/);
  });
  it("has the three new columns", () => {
    for (const c of ["attempt_status", "retake_reason", "replaces_attempt"]) expect(RESULT_COLUMNS).toContain(c);
  });
  it("says which readings were technical rejections (no attempt used) and which Height readings were superseded by a later one", () => {
    const h = keyOf(ATHS[0].id, "height"),
      v = keyOf(ATHS[0].id, "sit_ups");
    const r = resultRows({
      ...input,
      testKeys: ["height", "sit_ups"],
      permitted: (/** @type {string} */ k) => (k === "height" ? Infinity : 1),
      results: {
        [h]: {
          valid: true,
          value: 171,
          attemptsHistory: [
            att(170, { atMs: Date.UTC(2026, 11, 8, 10, 0) }),
            att(171, { atMs: Date.UTC(2026, 11, 8, 10, 5) }),
          ],
        },
        [v]: {
          valid: true,
          value: 20,
          attemptsHistory: [att(null, { reasons: [{ code: "PHONE_NOT_STEADY" }] }), att(20)],
        },
      },
    });
    expect(r.map(x => x.attempt_status)).toEqual(["superseded", "counted", "technical", "counted"]);
    expect(r[0].attempt_at).toBe("2026-12-08T10:00:00.000Z");
    expect(r[3].attempt_at).toBe("");
  });
  it("has the column attempt_at (the time of an attempt, for the earlier values that stay in the audit)", () => {
    expect(RESULT_COLUMNS).toContain("attempt_at");
  });
});

describe("the page records the camera movement of every attempt for the export (calibration, 11 Dec)", () => {
  it("the attempt's meta gets camPct (the same camMove as the HAND_HELD rule) and camShiftMaxPx, whatever the result was", async () => {
    const page = appText();
    expect(page).toMatch(/meta\.camPct = Math\.round\(camMove\(usable\) \* 100\) \/ 100/);
    expect(page).toMatch(/meta\.camShiftMaxPx = tenth\(shiftMax\)/);
    expect(page).toMatch(/const tenth = v => \(?v === null \? null : Math\.round\(v \* 10\) \/ 10\)?;/);
    expect(page).toMatch(/meta\.camFrameW = frameW;[\s\S]{0,60}meta\.camFrameH = frameH/);
    expect(page).toMatch(/if \(attemptOut\) \{[\s\S]{0,200}attemptOut\.meta = attemptMeta\(/);
    expect(page).toMatch(/Object\.assign\(meta, cameraMovement\(recordedFrames\)\);/); // inside the block that runs for every attempt with a result
  });
});
