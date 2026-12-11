// The calibration-day table: reason codes per test, split by what the attempt was meant to be. Synthetic CSV rows only; no footage.
import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { intent, buildTable, toMarkdown } from "../tools/validation/rejections_table.mjs";

const res = (/** @type {string} */ p, /** @type {string} */ test, /** @type {number} */ n, /** @type {string} */ valid, /** @type {string} */ conf, /** @type {string} */ codes, status = "counted") =>
  ({ participant_code: p, test_key: test, attempt_no: String(n), valid, confidence: conf, reason_codes: codes, attempt_status: status });
const ref = (/** @type {string} */ p, /** @type {string} */ test, /** @type {number} */ n, /** @type {string} */ notes) => ({ participant_code: p, test_key: test, attempt_no: String(n), notes });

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
  const reference = [ref("P1", "sit_and_reach", 1, "fault=none"), ref("P1", "sit_and_reach", 2, "fault=none"), ref("P2", "sit_and_reach", 1, "fault=knees"), ref("P2", "sit_and_reach", 2, "fault=none")];
  const t = buildTable(results, reference);
  it("counts a code on clean and on deliberate-fault attempts separately, and a rejection on a clean attempt is a false rejection", () => {
    const knee = t.rows.find(r => r.code === "SITREACH_KNEE_BENT");
    expect(knee).toMatchObject({ test: "sit_and_reach", attempts: 2, rejected: 2, clean: 1, cleanRejected: 1, fault: 1, faultRejected: 1, unlabelled: 0 });
  });
  it("splits an attempt with several reasons across its codes, and counts an attempt with none under '(no reason)'", () => {
    expect(t.rows.filter(r => r.test === "sit_and_reach").map(r => r.code).sort()).toEqual(["(no reason)", "SITREACH_KNEE_BENT", "SITREACH_PALMS_UNVERIFIED", "SITREACH_V_HEEL_GAP_UNVERIFIED"]);
  });
  it("summarises each test: attempts, valid, rejected, technical, green, amber, false rejections", () => {
    expect(t.summary.find(s => s.test === "sit_and_reach")).toEqual({ test: "sit_and_reach", attempts: 4, valid: 2, rejected: 2, technical: 0, green: 1, amber: 1, cleanAttempts: 3, cleanRejected: 1 });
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
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-")), tool = path.resolve(import.meta.dirname, "../tools/validation/rejections_table.mjs");
    const r = path.join(dir, "r.csv"), f = path.join(dir, "f.csv");
    fs.writeFileSync(r, "participant_code,test_key,attempt_no,valid,confidence,reason_codes,attempt_status\nP1,height,1,no,RED,HEIGHT_UNSTEADY,technical\n");
    fs.writeFileSync(f, "participant_code,test_key,attempt_no,notes\nP1,height,1,fault=none\n");
    const out = spawnSync("node", [tool, r, "--reference", f], { encoding: "utf8" });
    expect(out.status).toBe(0);
    expect(out.stdout).toContain("| height | HEIGHT_UNSTEADY | 1 | 1 | 1 | 1 | 0 | 0 | 0 |");
    expect(spawnSync("node", [tool], { encoding: "utf8" }).status).toBe(2);
  });
});
