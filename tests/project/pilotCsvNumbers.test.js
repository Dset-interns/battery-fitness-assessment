// The results file of a trial day: the numbers behind the checks of the jump and of sit and reach (src/report/pilotCsv.js).
import { describe, it, expect } from "vitest";
import { resultRows, RESULT_COLUMNS } from "@src/report/pilotCsv.js";
import { toCsv, parseCsv } from "@src/report/csv.js";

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

describe("the numbers behind the jump and Sit and Reach checks are in the results file (CTO gate freeze2, T-F9)", () => {
  const A = ATHS[0],
    mk = (/** @type {string} */ key, /** @type {object[]} */ hist) => ({
      ...input,
      testKeys: [key],
      results: { [keyOf(A.id, key)]: { valid: true, attemptsHistory: hist } },
    });
  const SR_CHECKS = {
    code: "AUDIT_SITREACH_CHECKS",
    valid: true,
    params: { footDeg: 78, heelGapCm: 29, fingertipCm: 1.5, palmTilt: 0.08, bounceCycles: 0, peakSpeed: 22 },
  };
  it("broad jump: the toe over the take-off line, in cm (negative = behind the line)", () => {
    const r = resultRows(
      mk("broad_jump", [
        {
          valid: true,
          value: 201,
          unit: "cm",
          confidence: "AMBER",
          reasons: [{ code: "BJ_TOE_NEAR_LINE", params: { cm: 1.4, tolCm: 3 } }],
          audit: [{ code: "AUDIT_BJUMP_LINE", params: { jumpCm: 201, toeOverLineCm: 1.4 }, valid: true }],
        },
      ]),
    )[0];
    expect([r.toe_over_line_cm, r.vj_heel_raise_cm, r.sr_setup_confirmed]).toEqual([1.4, "", ""]);
    const neg = resultRows(
      mk("broad_jump", [
        {
          valid: true,
          value: 190,
          unit: "cm",
          confidence: "GREEN",
          reasons: [],
          audit: [{ code: "AUDIT_BJUMP_LINE", params: { toeOverLineCm: -2.5 }, valid: true }],
        },
      ]),
    )[0];
    expect(neg.toe_over_line_cm).toBe(-2.5);
  });
  it("broad jump foul: a rejected attempt has no audit, so the cm over the line comes from the BJ_TOE_OVER_LINE reason; a far toe over the line has its own column", () => {
    const foul = resultRows(
      mk("broad_jump", [
        {
          valid: false,
          value: null,
          unit: "cm",
          confidence: "RED",
          reasons: [{ code: "BJ_TOE_OVER_LINE", params: { cm: 10 } }],
          audit: [{ code: "BJ_TOE_OVER_LINE", params: { cm: 10 }, valid: false }],
        },
      ]),
    )[0];
    expect([foul.toe_over_line_cm, foul.far_toe_over_line_cm, foul.valid]).toEqual([10, "", "no"]);
    const far = resultRows(
      mk("broad_jump", [
        {
          valid: true,
          value: 190,
          unit: "cm",
          confidence: "AMBER",
          reasons: [{ code: "BJ_FAR_TOE_OVER_LINE", params: { cm: 5 } }],
          audit: [{ code: "AUDIT_BJUMP_LINE", params: { toeOverLineCm: -2 }, valid: true }],
        },
      ]),
    )[0];
    expect([far.toe_over_line_cm, far.far_toe_over_line_cm]).toEqual([-2, 5]);
    const none = resultRows(
      mk("broad_jump", [
        {
          valid: true,
          value: 190,
          unit: "cm",
          confidence: "GREEN",
          reasons: [],
          audit: [{ code: "AUDIT_BJUMP_LINE", params: { toeOverLineCm: -2 }, valid: true }],
        },
      ]),
    )[0];
    expect(none.far_toe_over_line_cm).toBe("");
  });
  it("vertical jump: a rejected attempt for raised heels (technical) still carries the heel raise", () => {
    const r = resultRows(
      mk("vertical_jump", [
        {
          valid: false,
          value: null,
          unit: "cm",
          confidence: "RED",
          reasons: [{ code: "VJ_HEELS_RAISED", params: { cm: 10, maxCm: 4 } }],
          audit: [{ code: "VJ_HEELS_RAISED", params: { cm: 10, maxCm: 4 }, valid: false }],
        },
      ]),
    )[0];
    expect([r.attempt_status, r.vj_heel_raise_cm, r.valid]).toEqual(["technical", 10, "no"]);
  });
  it("vertical jump: the heel raise from the VJ_HEELS_RAISED reason", () => {
    const r = resultRows(
      mk("vertical_jump", [
        {
          valid: true,
          value: 30,
          unit: "cm",
          confidence: "AMBER",
          reasons: [{ code: "VJ_HEELS_RAISED", params: { cm: 10, maxCm: 4 } }],
        },
      ]),
    )[0];
    expect(r.vj_heel_raise_cm).toBe(10);
  });
  it("Sit and Reach: the check readings and whether the assessor ticked the set-up box, for each attempt", () => {
    const rows2 = resultRows(
      mk("sit_and_reach", [
        {
          valid: true,
          value: 30,
          unit: "cm",
          confidence: "GREEN",
          reasons: [],
          audit: [SR_CHECKS, { code: "AUDIT_SITREACH_SETUP_CONFIRMED", valid: true }],
        },
        {
          valid: true,
          value: 31,
          unit: "cm",
          confidence: "AMBER",
          reasons: [{ code: "SITREACH_V_HEEL_GAP_UNVERIFIED", params: {} }],
          audit: [SR_CHECKS],
        },
      ]),
    );
    expect(rows2.map(r => r.sr_setup_confirmed)).toEqual(["yes", "no"]);
    expect([
      rows2[0].sr_foot_deg,
      rows2[0].sr_heel_gap_cm,
      rows2[0].sr_fingertip_cm,
      rows2[0].sr_palm_tilt,
      rows2[0].sr_bounce_cycles,
      rows2[0].sr_peak_speed,
    ]).toEqual([78, 29, 1.5, 0.08, 0, 22]);
  });
  it("a number that was not read (null) or an attempt without the entry is an empty cell, never 0", () => {
    const r = resultRows(
      mk("sit_and_reach", [
        {
          valid: true,
          value: 30,
          unit: "cm",
          confidence: "AMBER",
          reasons: [],
          audit: [
            {
              code: "AUDIT_SITREACH_CHECKS",
              valid: true,
              params: {
                footDeg: null,
                heelGapCm: null,
                fingertipCm: null,
                palmTilt: null,
                bounceCycles: null,
                peakSpeed: null,
              },
            },
          ],
        },
      ]),
    )[0];
    expect([r.sr_foot_deg, r.sr_peak_speed]).toEqual(["", ""]);
    const none = resultRows(
      mk("height", [{ valid: true, value: 170, unit: "cm", confidence: "GREEN", reasons: [] }]),
    )[0];
    expect([none.toe_over_line_cm, none.vj_heel_raise_cm, none.sr_foot_deg, none.sr_setup_confirmed]).toEqual([
      "",
      "",
      "",
      "",
    ]);
  });
  it("30 m run and shuttle: which way the finish was read (pose torso or the motion fallback), so the field team can count both", () => {
    const mkS = (/** @type {string} */ key, /** @type {string} */ code) =>
      resultRows(
        mk(key, [
          { valid: true, value: 5.4, unit: "s", confidence: "AMBER", reasons: [], method: { code }, audit: [] },
        ]),
      )[0];
    expect([
      mkS("sprint_30m", "METHOD_SPRINT_TORSO").finish_source,
      mkS("sprint_30m", "METHOD_SPRINT_MOTION").finish_source,
    ]).toEqual(["pose", "motion"]);
    expect([
      mkS("shuttle_run", "METHOD_SHUTTLE_TORSO").finish_source,
      mkS("shuttle_run", "METHOD_SHUTTLE_MOTION").finish_source,
    ]).toEqual(["pose", "motion"]);
    expect(mkS("sprint_30m", "METHOD_ENDURANCE").finish_source).toBe("");
    const none = resultRows(
      mk("sprint_30m", [
        {
          valid: false,
          value: null,
          unit: "s",
          confidence: "RED",
          reasons: [{ code: "LINES_NOT_SET_SPRINT" }],
          method: null,
          audit: [],
        },
      ]),
    )[0];
    expect(none.finish_source).toBe("");
  });
  it("reason_params: the params of every reason of the attempt as compact JSON keyed by code, and the camera movement of every attempt, accepted ones too", () => {
    const row = resultRows(
      mk("sit_and_reach", [
        {
          valid: false,
          value: null,
          unit: "cm",
          confidence: "RED",
          reasons: [
            { code: "SITREACH_KNEES", params: { kneeDeg: 150 } },
            { code: "HAND_HELD", params: { camPct: 0.45 } },
            { code: "SITREACH_PALMS_UNVERIFIED" },
          ],
          meta: { camPct: 0.45, camShiftMaxPx: 3.4 },
        },
      ]),
    )[0];
    expect(JSON.parse(/** @type {string} */ (row.reason_params))).toEqual({
      SITREACH_KNEES: { kneeDeg: 150 },
      HAND_HELD: { camPct: 0.45 },
      CAMERA_MOVEMENT: { camPct: 0.45, shiftMaxPx: 3.4 },
    });
    expect(row.reason_params).not.toMatch(/\s/); // compact
  });
  it("an accepted attempt with no reasons still carries its camera movement; one with nothing to say has an empty cell, never 0 or {}", () => {
    const acc = resultRows(
      mk("height", [
        {
          valid: true,
          value: 170,
          unit: "cm",
          confidence: "GREEN",
          reasons: [],
          meta: { camPct: 0.1, camShiftMaxPx: null },
        },
      ]),
    )[0];
    expect(JSON.parse(/** @type {string} */ (acc.reason_params))).toEqual({ CAMERA_MOVEMENT: { camPct: 0.1 } });
    const none = resultRows(
      mk("height", [{ valid: true, value: 170, unit: "cm", confidence: "GREEN", reasons: [] }]),
    )[0];
    expect(none.reason_params).toBe("");
  });
  it("only numbers, booleans and codes are exported: never names, ids or free text (a nested object, a non-finite number, null and any other text is left out)", () => {
    const row = resultRows(
      mk("height", [
        {
          valid: true,
          value: 170,
          unit: "cm",
          confidence: "AMBER",
          reasons: [
            {
              code: "X_CODE",
              params: {
                a: 1.5,
                b: "FINISH_WHY_UNKNOWN",
                c: true,
                t: "12:34",
                d: { n: 1 },
                e: NaN,
                f: Infinity,
                g: null,
                name: "Asha Verma",
                id: "1234 5678 9012",
                free: "check the left knee",
                lower: "finish_why",
                mixed: "Asha_Verma1",
                long: "A".repeat(80),
                email: "a@b.c",
              },
            },
          ],
        },
      ]),
    )[0];
    expect(JSON.parse(/** @type {string} */ (row.reason_params))).toEqual({
      X_CODE: { a: 1.5, b: "FINISH_WHY_UNKNOWN", c: true, t: "12:34" },
    });
  });
  it("the camera movement carries the analysis frame size, so a pixel shift can be read as a fraction of the frame", () => {
    const row = resultRows(
      mk("height", [
        {
          valid: true,
          value: 170,
          unit: "cm",
          confidence: "GREEN",
          reasons: [],
          meta: { camShiftMaxPx: 6, camFrameW: 1280, camFrameH: 720 },
        },
      ]),
    )[0];
    expect(JSON.parse(/** @type {string} */ (row.reason_params))).toEqual({
      CAMERA_MOVEMENT: { shiftMaxPx: 6, frameW: 1280, frameH: 720 },
    });
  });
  it("round-trips through the CSV writer and parseCsv (braces and quotes survive), and the column comes right after finish_source", () => {
    const rows = resultRows(
      mk("sit_and_reach", [
        {
          valid: true,
          value: 30,
          unit: "cm",
          confidence: "AMBER",
          reasons: [{ code: "SITREACH_KNEES", params: { kneeDeg: 150, why: "KNEE_BENT_AT_REACH" } }],
          meta: { camPct: 0.2 },
        },
      ]),
    );
    const back = parseCsv(toCsv(RESULT_COLUMNS, rows))[0];
    expect(JSON.parse(back.reason_params)).toEqual({
      SITREACH_KNEES: { kneeDeg: 150, why: "KNEE_BENT_AT_REACH" },
      CAMERA_MOVEMENT: { camPct: 0.2 },
    });
    expect(RESULT_COLUMNS.indexOf("reason_params")).toBe(RESULT_COLUMNS.indexOf("finish_source") + 1); // the four continuity columns follow it
  });
  it("the new columns are at the end, so the files of the earlier pilot keep their column order", () => {
    const after = RESULT_COLUMNS.slice(RESULT_COLUMNS.indexOf("session_date") + 1); // the earlier pilot's last column is session_date: everything added since comes after it, oldest first
    expect(after).toEqual([
      "toe_over_line_cm",
      "vj_heel_raise_cm",
      "sr_foot_deg",
      "sr_heel_gap_cm",
      "sr_fingertip_cm",
      "sr_palm_tilt",
      "sr_bounce_cycles",
      "sr_peak_speed",
      "sr_setup_confirmed",
      "far_toe_over_line_cm",
      "finish_source",
      "reason_params",
      "take_continuous",
      "take_breaks",
      "max_frame_gap_ms",
      "file_missing_ms",
    ]);
  });
});
