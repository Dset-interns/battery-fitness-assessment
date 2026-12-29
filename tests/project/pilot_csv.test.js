import { appText } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { participantCode, resultRows, referenceRows, RESULT_COLUMNS, REFERENCE_COLUMNS } from "@src/report/pilotCsv.js";
import { csvCell, toCsv, parseCsv } from "@src/report/csv.js";
import { join, agreement } from "../../tools/validation/agreement.mjs";

describe("one CSV cell", () => {
  it("leaves plain text and numbers alone", () => {
    expect([csvCell("abc"), csvCell(12.5), csvCell(0), csvCell(-3)]).toEqual(["abc", "12.5", "0", "-3"]);
  });
  it("writes missing values and non-finite numbers as empty", () => {
    expect([csvCell(null), csvCell(undefined), csvCell(NaN), csvCell(Infinity)]).toEqual(["", "", "", ""]);
  });
  it("quotes a cell with a comma, a quote or a line break, doubling the quotes", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("a\nb")).toBe('"a\nb"');
  });
  it("defuses a text cell a spreadsheet would run as a formula", () => {
    for (const s of ["=SUM(A1)", "+1+1", "@cmd", "-2+3", "\tx"]) expect(csvCell(s)).toBe("'" + s);
  });
  it("does not touch a number written as text, such as -3 or 12.5", () => {
    expect([csvCell("-3"), csvCell("12.5")]).toEqual(["-3", "12.5"]);
  });
});

describe("CSV text", () => {
  it("has a header, CRLF line ends and a final line end", () => {
    expect(toCsv(["a", "b"], [{ a: 1, b: "x" }, { a: 2 }])).toBe("a,b\r\n1,x\r\n2,\r\n");
  });
  it("round-trips awkward text", () => {
    const rows = [
      { a: 'he said "no", twice', b: "line1\nline2" },
      { a: "=1+1", b: "" },
    ];
    expect(parseCsv(toCsv(["a", "b"], rows))).toEqual(rows);
  });
  it("reads files with a byte-order mark, LF or CRLF, and blank lines", () => {
    expect(parseCsv("﻿a,b\n1,2\n\n3,4\n")).toEqual([
      { a: "1", b: "2" },
      { a: "3", b: "4" },
    ]);
  });
  it("reads an empty file as no rows", () => {
    expect(parseCsv("")).toEqual([]);
  });
  it("round-trips any text (property)", () => {
    fc.assert(
      fc.property(fc.array(fc.record({ a: fc.string(), b: fc.string() }), { maxLength: 8 }), rows => {
        const clean = rows.map(r => ({ a: r.a.replace(/^'/, "x"), b: r.b.replace(/^'/, "x") })); // a leading apostrophe before = + - @ is the one ambiguous case
        return JSON.stringify(parseCsv(toCsv(["a", "b"], clean))) === JSON.stringify(clean);
      }),
      { numRuns: 150 },
    );
  });
});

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

describe("the results file", () => {
  const rows = resultRows(input);
  it("has one row per attempt: two sit-up attempts and one sprint", () => {
    expect(rows.map(r => [r.test_key, r.attempt_no])).toEqual([
      ["sit_ups", 1],
      ["sit_ups", 2],
      ["sprint_30m", 1],
    ]);
  });
  it("marks a rejected attempt with its reason code and an English label, and no value", () => {
    expect([rows[0].valid, rows[0].app_value, rows[0].confidence]).toEqual(["no", "", "RED"]);
    expect([rows[0].reason_codes, rows[0].reason_labels]).toEqual(["SITUP_ALL_FOULED", "Situp all fouled"]);
  });
  it("lists the codes of an amber result joined with semicolons, the labels with semicolon and space, and nothing for a green one", () => {
    expect([rows[1].reason_codes, rows[1].reason_labels]).toEqual(["KNEE_OVER;SHORT_CLIP", "Knee over; Short clip"]);
    expect([rows[2].reason_codes, rows[2].reason_labels]).toEqual(["", ""]);
  });
  it("has no reject_reason column any more", () => {
    expect(RESULT_COLUMNS).not.toContain("reject_reason");
    expect(RESULT_COLUMNS).toContain("reason_codes");
  });
  it("carries the value, the confidence, the frame rate and the go time of a counted attempt", () => {
    expect([rows[1].app_value, rows[1].unit, rows[1].confidence, rows[1].fps, rows[1].go_ms]).toEqual([
      22,
      "reps",
      "AMBER",
      29,
      3500,
    ]);
  });
  it("identifies people by a code, age and gender only", () => {
    expect([rows[0].participant_code, rows[0].age_years, rows[0].gender]).toEqual(["P000123", 16, "M"]);
    const text = toCsv(RESULT_COLUMNS, rows);
    for (const secret of ["Never Exported", "Secret School", "SECRET-ID", "Other Name"])
      expect(text).not.toContain(secret);
  });
  it("carries the frame rate the analysis saw, the device tier and the pose time per frame", () => {
    const x = resultRows({
      ...input,
      results: {
        [keyOf(ATHS[1].id, "height")]: {
          valid: true,
          value: 150,
          unit: "cm",
          confidence: "GREEN",
          meta: { fps: 30, fpsEffective: 24.5, tier: "mid", poseMs: 41, clipSec: 12.4 },
        },
      },
    })[0];
    expect([x.fps_effective, x.tier, x.pose_ms, x.clip_seconds]).toEqual([24.5, "mid", 41, 12.4]);
  });
  it("carries whether the recording was one continuous take, what broke it and the longest gap between frames", () => {
    const one = (/** @type {unknown} */ take) =>
      resultRows({
        ...input,
        results: {
          [keyOf(ATHS[1].id, "height")]: {
            valid: true,
            value: 150,
            unit: "cm",
            confidence: "GREEN",
            meta: { fps: 30, take },
          },
        },
      })[0];
    const cells = (/** @type {Record<string, unknown>} */ r) => [r.take_continuous, r.take_breaks, r.max_frame_gap_ms];
    expect(cells(one({ continuous: true, findings: [], maxFrameGapMs: 41 }))).toEqual(["yes", "", 41]);
    expect(one({ continuous: true, findings: [], maxFrameGapMs: 41, fileMissingMs: 180 }).file_missing_ms).toBe(180);
    expect(one({ continuous: true, findings: [], maxFrameGapMs: 41, fileMissingMs: -40 }).file_missing_ms).toBe(-40); // a file a little longer than the recording time
    expect(one({ continuous: true, findings: [], maxFrameGapMs: 41, fileMissingMs: null }).file_missing_ms).toBe(""); // the file gave no duration
    expect(
      cells(
        one({
          continuous: false,
          findings: [
            { code: "TAKE_APP_IN_BACKGROUND", params: { atSec: 5, forSec: 2.5 } },
            { code: "TAKE_FRAMES_STOPPED", params: { atSec: 5, forSec: 2.6, gaps: 1, maxSec: 1 } },
          ],
          maxFrameGapMs: 2600,
        }),
      ),
    ).toEqual(["no", "TAKE_APP_IN_BACKGROUND;TAKE_FRAMES_STOPPED", 2600]);
  });
  it("leaves the continuity cells empty for an attempt that was not checked: 'not checked' is never written as 'yes'", () => {
    const one = (/** @type {unknown} */ meta) =>
      resultRows({
        ...input,
        results: { [keyOf(ATHS[1].id, "height")]: { valid: true, value: 150, unit: "cm", confidence: "GREEN", meta } },
      })[0];
    for (const meta of [
      { fps: 30 },
      undefined,
      { take: null },
      { take: "yes" },
      { take: { continuous: null, findings: [], maxFrameGapMs: null } },
      { take: { continuous: "true", findings: "x", maxFrameGapMs: "41" } },
      { take: { findings: [null, {}, { code: 7 }], maxFrameGapMs: NaN } },
    ]) {
      const r = one(meta);
      expect([r.take_continuous, r.take_breaks, r.max_frame_gap_ms, r.file_missing_ms], JSON.stringify(meta)).toEqual([
        "",
        "",
        "",
        "",
      ]);
    }
  });
  it("puts the four continuity columns last, after finish_source and reason_params, so every column of the earlier files keeps its place", () => {
    expect(RESULT_COLUMNS.slice(-4)).toEqual(["take_continuous", "take_breaks", "max_frame_gap_ms", "file_missing_ms"]);
    expect(RESULT_COLUMNS.at(-5)).toBe("reason_params");
    expect(RESULT_COLUMNS.at(-6)).toBe("finish_source");
    const text = toCsv(RESULT_COLUMNS, rows),
      head = text.replace(/^﻿/, "").split("\r\n")[0];
    expect(head).toContain(",finish_source,reason_params,take_continuous,take_breaks,max_frame_gap_ms,file_missing_ms");
    expect(parseCsv(text)[0]).toMatchObject({
      take_continuous: "",
      take_breaks: "",
      max_frame_gap_ms: "",
      file_missing_ms: "",
    }); // the fixtures above were recorded without the check
  });
  it("carries what the camera delivered: size and frame rate, empty when not known", () => {
    const x = resultRows({
      ...input,
      results: {
        [keyOf(ATHS[1].id, "height")]: {
          valid: true,
          value: 150,
          unit: "cm",
          confidence: "AMBER",
          meta: { camW: 1280, camH: 720, camFps: 29.7 },
        },
      },
    })[0];
    expect([x.camera_w, x.camera_h, x.camera_fps]).toEqual([1280, 720, 29.7]);
    expect([rows[0].camera_w, rows[0].camera_fps]).toEqual(["", ""]);
  });
  it("uses the documented column order", () => {
    expect(toCsv(RESULT_COLUMNS, rows).split("\r\n")[0]).toBe(RESULT_COLUMNS.join(","));
  });
  it("falls back to the session build and profile", () => {
    expect([rows[2].build, rows[2].protocol_profile, rows[2].session_date]).toEqual([
      "0.2.0 · 2026-11-30",
      "KHOJ_2026",
      "2026-12-05",
    ]);
  });
  it("is empty when nothing was recorded", () => {
    expect(resultRows({ ...input, results: {} })).toEqual([]);
  });
  it("a result with no history is one attempt", () => {
    const one = resultRows({
      ...input,
      results: { [keyOf(ATHS[1].id, "height")]: { valid: true, value: 150.2, unit: "cm", confidence: "GREEN" } },
    });
    expect(one).toHaveLength(1);
    expect(one[0].app_value).toBe(150.2);
  });
});

describe("the reference template", () => {
  const rows = referenceRows(input, { sit_ups: "reps", sprint_30m: "s", height: "cm" });
  it("has one row per app attempt, with the unit filled in and the observer's columns empty", () => {
    expect(rows).toHaveLength(3);
    expect(rows[1]).toMatchObject({
      participant_code: "P000123",
      test_key: "sit_ups",
      attempt_no: 2,
      unit: "reps",
      reference_value: "",
      reference_value_b: "",
      observer: "",
    });
  });
  it("does not show the observer the app's value", () => {
    const text = toCsv(REFERENCE_COLUMNS, rows);
    expect(REFERENCE_COLUMNS).not.toContain("app_value");
    expect(text).not.toMatch(/22|6\.12/);
  });
  it("the codes and attempt numbers match the results file, so the two join", () => {
    /** @param {Array<Record<string, unknown>>} r */
    const keys = r => r.map(x => `${x.participant_code}|${x.test_key}|${x.attempt_no}`);
    expect(keys(rows)).toEqual(keys(resultRows(input)));
  });
  it("participant codes are six digits behind a P", () => {
    expect([participantCode(7), participantCode("abc99")]).toEqual(["P000007", "P000099"]);
  });
});

describe("agreement between the app and the reference", () => {
  /**
   * @param {number} n
   * @param {string} test
   * @param {number|string} v
   * @param {string} [conf]
   * @param {string} [valid]
   * @param {Record<string, string>} [extra]
   */
  const app = (n, test, v, conf = "GREEN", valid = "yes", extra = {}) => ({
    participant_code: "P" + n,
    test_key: test,
    attempt_no: "1",
    app_value: String(v),
    unit: test === "sit_ups" ? "reps" : "cm",
    valid,
    confidence: conf,
    reason_labels: "",
    age_years: "16",
    gender: "M",
    ...extra,
  });
  /** @param {number} n @param {string} test @param {number} v @param {Record<string, string>} [extra] */
  const ref = (n, test, v, extra = {}) => ({
    participant_code: "P" + n,
    test_key: test,
    attempt_no: "1",
    unit: test === "sit_ups" ? "reps" : "cm",
    reference_value: String(v),
    reference_value_b: "",
    ...extra,
  });
  it("height: differences +1, -1, 0, +2 give bias 0.5, sd 1.291, limits -2.030 to 3.030, three of four within 1 cm", () => {
    const a = [app(1, "height", 151), app(2, "height", 149), app(3, "height", 150), app(4, "height", 152, "AMBER")];
    const r = [1, 2, 3, 4].map(n => ref(n, "height", 150));
    const { pairs, problems } = join(a, r);
    expect(problems).toEqual([]);
    const h = agreement(pairs).height;
    expect([h.compared, h.bias, h.sd, h.loaLow, h.loaHigh, h.largestAbsError, h.shareWithinTolerance]).toEqual([
      4, 0.5, 1.291, -2.03, 3.03, 2, 0.75,
    ]);
    expect(h.byConfidence).toEqual({
      GREEN: { n: 3, shareWithinTolerance: 1 },
      AMBER: { n: 1, shareWithinTolerance: 0 },
      RED: { n: 0, shareWithinTolerance: null },
    });
  });
  it("sit-ups: 4 of 5 counts equal the reference is 0.8, below the 95 percent target; an assessor disagreement is left out and reported", () => {
    const a = [22, 20, 18, 25, 30, 12].map((v, i) => app(i + 1, "sit_ups", v));
    const r = [22, 20, 18, 25, 28, 12].map((v, i) =>
      ref(i + 1, "sit_ups", v, i === 5 ? { reference_value_b: "14" } : {}),
    );
    const s = agreement(join(a, r).pairs).sit_ups;
    expect([s.compared, s.disagreeingAssessors, s.exactAgreement, s.meetsTarget, s.largestError]).toEqual([
      5,
      1,
      0.8,
      false,
      2,
    ]);
  });
  it("rejected attempts are counted with their reasons and left out of the error figures", () => {
    const a = [app(1, "height", "", "RED", "no", { reason_labels: "Too close" }), app(2, "height", 150)];
    const h = agreement(join(a, [ref(1, "height", 150), ref(2, "height", 150)]).pairs).height;
    expect([h.attempts, h.compared, h.rejected, h.rejectReasons]).toEqual([2, 1, 1, { "Too close": 1 }]);
  });
  it("reports a missing reference row, a reference row with no attempt, a duplicate, and a unit mismatch", () => {
    const a = [app(1, "height", 150), app(2, "height", 150)];
    const r = [ref(2, "height", 150, { unit: "m" }), ref(3, "height", 150), ref(3, "height", 151)];
    const { pairs, problems } = join(a, r);
    expect(pairs).toEqual([]);
    expect(problems).toEqual(
      expect.arrayContaining([
        "no reference row for P1|height|1",
        "unit differs for P2|height|1: app cm, reference m",
        "reference row without an app attempt: P3|height|1",
        "duplicate reference row P3|height|1",
      ]),
    );
  });
  it("a test with no accuracy target is listed, not scored", () => {
    const x = agreement(join([app(1, "weight", 40)], [ref(1, "weight", 40)]).pairs).weight;
    expect(x.note).toMatch(/no accuracy target/);
  });
  it("handles a single pair without dividing by zero", () => {
    const h = agreement(join([app(1, "height", 150)], [ref(1, "height", 151)]).pairs).height;
    expect([h.bias, h.sd, h.loaLow]).toEqual([-1, null, null]);
  });
});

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
