// The results file of a trial day, and its comparison with the reference (src/report/pilotCsv.js).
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
