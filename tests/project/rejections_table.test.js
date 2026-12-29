// The calibration-day table: reason codes per test, split by what the attempt was meant to be. Synthetic CSV rows
// only; no footage.
import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { RESULT_COLUMNS } from "@src/report/pilotCsv.js";
import { parseCsv, toCsv } from "@src/report/csv.js";
import { join } from "../../tools/validation/agreement.mjs";
import { intent, buildTable, toMarkdown, paramStats } from "../../tools/validation/rejections_table.mjs";

const res = (
  /** @type {string} */ p,
  /** @type {string} */ test,
  /** @type {number} */ n,
  /** @type {string} */ valid,
  /** @type {string} */ conf,
  /** @type {string} */ codes,
  status = "counted",
) => ({
  participant_code: p,
  test_key: test,
  attempt_no: String(n),
  valid,
  confidence: conf,
  reason_codes: codes,
  attempt_status: status,
});
const ref = (
  /** @type {string} */ p,
  /** @type {string} */ test,
  /** @type {number} */ n,
  /** @type {string} */ notes,
) => ({ participant_code: p, test_key: test, attempt_no: String(n), notes });

describe("what an attempt was meant to be", () => {
  it("reads the fault token from the notes of the reference row", () => {
    expect(intent("heels wide fault=none clothing loose")).toBe("clean");
    expect(intent("FAULT=Bounce")).toBe("fault");
    expect(intent("fault=knees-bent")).toBe("fault");
    expect(intent("")).toBe("unlabelled");
    expect(intent(undefined)).toBe("unlabelled");
    expect(intent("no token here")).toBe("unlabelled");
  });
});

describe("the table", () => {
  const results = [
    res("P1", "sit_and_reach", 1, "no", "RED", "SITREACH_KNEE_BENT", "counted"),
    res("P1", "sit_and_reach", 2, "yes", "GREEN", ""),
    res("P2", "sit_and_reach", 1, "no", "RED", "SITREACH_KNEE_BENT", "counted"),
    res("P2", "sit_and_reach", 2, "yes", "AMBER", "SITREACH_PALMS_UNVERIFIED;SITREACH_V_HEEL_GAP_UNVERIFIED"),
    res("P3", "height", 1, "no", "RED", "HEIGHT_UNSTEADY", "technical"),
  ];
  const reference = [
    ref("P1", "sit_and_reach", 1, "fault=none"),
    ref("P1", "sit_and_reach", 2, "fault=none"),
    ref("P2", "sit_and_reach", 1, "fault=knees"),
    ref("P2", "sit_and_reach", 2, "fault=none"),
  ];
  const t = buildTable(results, reference);
  it("counts a code on clean and on deliberate-fault attempts separately, and a rejection on a clean attempt is a false rejection", () => {
    const knee = t.rows.find(r => r.code === "SITREACH_KNEE_BENT");
    expect(knee).toMatchObject({
      test: "sit_and_reach",
      attempts: 2,
      rejected: 2,
      clean: 1,
      cleanRejected: 1,
      fault: 1,
      faultRejected: 1,
      unlabelled: 0,
    });
  });
  it("splits an attempt with several reasons across its codes, and counts an attempt with none under '(no reason)'", () => {
    expect(
      t.rows
        .filter(r => r.test === "sit_and_reach")
        .map(r => r.code)
        .sort(),
    ).toEqual(["(no reason)", "SITREACH_KNEE_BENT", "SITREACH_PALMS_UNVERIFIED", "SITREACH_V_HEEL_GAP_UNVERIFIED"]);
  });
  it("summarises each test: attempts, valid, rejected, technical, green, amber, false rejections", () => {
    expect(t.summary.find(s => s.test === "sit_and_reach")).toEqual({
      test: "sit_and_reach",
      attempts: 4,
      valid: 2,
      rejected: 2,
      technical: 0,
      green: 1,
      amber: 1,
      cleanAttempts: 3,
      cleanRejected: 1,
    });
    expect(t.summary.find(s => s.test === "height")).toMatchObject({ attempts: 1, technical: 1, rejected: 1 });
  });
  it("a result row with no reference row is unlabelled and counted as unmatched; no reference files at all is all unlabelled with no unmatched warning", () => {
    expect(t.unmatched).toBe(1);
    const none = buildTable(results, []);
    expect([none.unmatched, none.rows.every(r => r.clean === 0 && r.fault === 0)]).toEqual([0, true]);
  });
  it("prints markdown with both tables", () => {
    const md = toMarkdown(t);
    expect(md).toContain("| sit_and_reach | SITREACH_KNEE_BENT | 2 | 2 | 1 | 1 | 1 | 1 | 0 |");
    expect(md).toContain("clean rejected (false rejections)");
  });
});

describe("the command line", () => {
  it("prints the table for a results file and its reference file, and the usage with no file", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-")),
      tool = path.resolve(import.meta.dirname, "../../tools/validation/rejections_table.mjs");
    const r = path.join(dir, "r.csv"),
      f = path.join(dir, "f.csv");
    fs.writeFileSync(
      r,
      "participant_code,test_key,attempt_no,valid,confidence,reason_codes,attempt_status\nP1,height,1,no,RED,HEIGHT_UNSTEADY,technical\n",
    );
    fs.writeFileSync(f, "participant_code,test_key,attempt_no,notes\nP1,height,1,fault=none\n");
    const out = spawnSync("node", [tool, r, "--reference", f], { encoding: "utf8" });
    expect(out.status).toBe(0);
    expect(out.stdout).toContain("| height | HEIGHT_UNSTEADY | 1 | 1 | 1 | 1 | 0 | 0 | 0 |");
    expect(spawnSync("node", [tool], { encoding: "utf8" }).status).toBe(2);
  });
});

describe("numeric parameters per reason code: min, median and max, split clean against deliberate fault (calibration, 11 Dec)", () => {
  const withParams = (
    /** @type {string} */ p,
    /** @type {number} */ n,
    /** @type {string} */ params,
    test = "sit_and_reach",
  ) => ({ ...res(p, test, n, "yes", "AMBER", "SITREACH_KNEES"), reason_params: params });
  const results = [
    withParams("P1", 1, '{"SITREACH_KNEES":{"kneeDeg":150},"CAMERA_MOVEMENT":{"shiftMaxPx":2}}'),
    withParams("P2", 1, '{"SITREACH_KNEES":{"kneeDeg":160},"CAMERA_MOVEMENT":{"shiftMaxPx":4}}'),
    withParams("P3", 1, '{"SITREACH_KNEES":{"kneeDeg":170},"CAMERA_MOVEMENT":{"shiftMaxPx":9}}'),
    withParams("P4", 1, '{"SITREACH_KNEES":{"kneeDeg":120,"note":"text"}}'),
    withParams("P5", 1, "not json"),
    withParams("P6", 1, ""),
  ];
  const reference = ["P1", "P2", "P3"]
    .map(p => ref(p, "sit_and_reach", 1, "fault=none"))
    .concat([ref("P4", "sit_and_reach", 1, "fault=knees")]);
  const stats = paramStats(results, reference);
  it("gives n, min, median and max of each numeric param of each code, for clean and for fault attempts", () => {
    const knee = stats.filter(r => r.code === "SITREACH_KNEES" && r.param === "kneeDeg");
    expect(knee.find(r => r.intent === "clean")).toMatchObject({
      test: "sit_and_reach",
      n: 3,
      min: 150,
      median: 160,
      max: 170,
    });
    expect(knee.find(r => r.intent === "fault")).toMatchObject({ n: 1, min: 120, median: 120, max: 120 });
  });
  it("includes the camera movement of accepted attempts (a code that is not a reason)", () => {
    const cam = stats.find(r => r.code === "CAMERA_MOVEMENT" && r.param === "shiftMaxPx" && r.intent === "clean");
    expect(cam).toMatchObject({ n: 3, min: 2, median: 4, max: 9 });
  });
  it("leaves out text params, an unreadable JSON cell and an empty cell, and does not count them; a median of an even count is the mean of the middle two", () => {
    expect(stats.some(r => r.param === "note")).toBe(false);
    expect(stats.filter(r => r.intent === "unlabelled").length).toBe(0); // P5 and P6 carry nothing usable
    const even = paramStats(
      [withParams("P1", 1, '{"A":{"v":1}}'), withParams("P2", 1, '{"A":{"v":4}}')],
      [ref("P1", "sit_and_reach", 1, "fault=none"), ref("P2", "sit_and_reach", 1, "fault=none")],
    );
    expect(even[0].median).toBe(2.5);
  });
  it("the markdown has the parameter table", () => {
    const md = toMarkdown({ ...buildTable(results, reference), params: stats });
    expect(md).toContain("## Numeric parameters per reason code");
    expect(md).toContain("| sit_and_reach | SITREACH_KNEES | kneeDeg | clean | 3 | 150 | 160 | 170 |");
  });
  it("the command line prints it when the results file has the column", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rt2-")),
      tool = path.resolve(import.meta.dirname, "../../tools/validation/rejections_table.mjs");
    const r = path.join(dir, "r.csv"),
      f = path.join(dir, "f.csv");
    fs.writeFileSync(
      r,
      'participant_code,test_key,attempt_no,valid,confidence,reason_codes,attempt_status,reason_params\nP1,sit_and_reach,1,yes,AMBER,SITREACH_KNEES,counted,"{""SITREACH_KNEES"":{""kneeDeg"":150}}"\n',
    );
    fs.writeFileSync(f, "participant_code,test_key,attempt_no,notes\nP1,sit_and_reach,1,fault=none\n");
    const out = spawnSync("node", [tool, r, "--reference", f], { encoding: "utf8" });
    expect(out.stdout).toContain("| sit_and_reach | SITREACH_KNEES | kneeDeg | clean | 1 | 150 | 150 | 150 |");
  });
});

describe("the files are read by header name, never by position (owner decision 11 Dec): the column order may change, and columns may be added", () => {
  const cols = [
    "participant_code",
    "test_key",
    "attempt_no",
    "valid",
    "confidence",
    "reason_codes",
    "attempt_status",
    "reason_params",
    "app_value",
    "unit",
  ];
  const rows = [
    {
      participant_code: "P1",
      test_key: "sit_and_reach",
      attempt_no: "1",
      valid: "no",
      confidence: "RED",
      reason_codes: "SITREACH_KNEES",
      attempt_status: "counted",
      reason_params: '{"SITREACH_KNEES":{"kneeDeg":150}}',
      app_value: "",
      unit: "cm",
    },
    {
      participant_code: "P2",
      test_key: "sit_and_reach",
      attempt_no: "1",
      valid: "yes",
      confidence: "GREEN",
      reason_codes: "",
      attempt_status: "counted",
      reason_params: "",
      app_value: "31",
      unit: "cm",
    },
  ];
  const reference = [
    { participant_code: "P1", test_key: "sit_and_reach", attempt_no: "1", notes: "fault=none" },
    { participant_code: "P2", test_key: "sit_and_reach", attempt_no: "1", notes: "fault=none" },
  ];
  /** @param {string[]} order */
  const asCsv = order => parseCsv(toCsv(order, rows));
  it("the same table comes out of a results file with its columns in reverse order, and with unknown columns in between", () => {
    const base = buildTable(asCsv(cols), reference),
      reversed = buildTable(asCsv([...cols].reverse()), reference);
    const extra = parseCsv(
      toCsv(
        ["zz_new_column", ...cols.slice(0, 5), "another_new", ...cols.slice(5)],
        rows.map(r => ({ ...r, zz_new_column: "x", another_new: "y" })),
      ),
    );
    expect(reversed).toEqual(base);
    expect(buildTable(extra, reference)).toEqual(base);
    expect(paramStats(asCsv([...cols].reverse()), reference)).toEqual(paramStats(asCsv(cols), reference));
  });
  it("the agreement join reads the key and the values by header too, whatever the order", () => {
    const refRows = [
      {
        participant_code: "P2",
        test_key: "sit_and_reach",
        attempt_no: "1",
        unit: "cm",
        reference_value: "30.5",
        reference_value_b: "",
        reference_instrument: "tape",
        observer: "o",
        device_model: "m",
        lighting: "l",
        notes: "",
      },
    ];
    const a = join(asCsv(cols), refRows),
      b = join(asCsv([...cols].reverse()), refRows);
    expect(b.pairs).toEqual(a.pairs);
    expect(a.pairs.length).toBe(1);
    expect(RESULT_COLUMNS.length).toBeGreaterThan(30); // the real results file has many more columns than this fixture: nothing here depends on their number or place
  });
});
