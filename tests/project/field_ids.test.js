// The laptop script that gives the printed participant IDs (P001...) to the app's codes and cross-checks the files
// against the participant log.
// The map comes from the log (the code is shown on the phone); nothing is taken from the order. Pure parts on
// synthetic CSV text; no footage.
import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseMap, crossCheck, relabel } from "../../tools/validation/field_ids.mjs";

const MAP = "participant_id,codes,age,sex\nP001,P482913;P120044,17,F\nP002,P900001,19,M\n";
const row = (/** @type {string} */ code, age = "17", gender = "F") => ({
  participant_code: code,
  age_years: age,
  gender,
});

describe("the map from the daily log", () => {
  it("reads an ID with the code on each phone, and age and sex", () => {
    const { entries, problems } = parseMap(MAP);
    expect(problems).toEqual([]);
    expect(entries[0]).toEqual({ id: "P001", codes: ["P482913", "P120044"], age: "17", sex: "F" });
  });
  it("refuses a code that is not P and six digits, a code given twice or to two IDs, a repeated ID, an ID with no code", () => {
    expect(parseMap("participant_id,codes\nP001,P12\n").problems.join("|")).toMatch(/not P and six digits/);
    expect(parseMap("participant_id,codes\nP001,P000001\nP002,P000001\n").problems.join("|")).toMatch(
      /given to P001 and P002/,
    );
    expect(parseMap("participant_id,codes\nP001,P000001\nP001,P000002\n").problems.join("|")).toMatch(/appears twice/);
    expect(parseMap("participant_id,codes\nP001,\n").problems.join("|")).toMatch(/no code/);
  });
});

describe("the cross-check against the files", () => {
  const { entries } = parseMap(MAP);
  it("maps either phone's code to the same ID", () => {
    const r = crossCheck(entries, [row("P482913"), row("P120044"), row("P900001", "19", "M")]);
    expect([r.errors, r.warnings, r.codeToId.P120044, r.codeToId.P900001]).toEqual([[], [], "P001", "P002"]);
  });
  it("a code in the files that is not in the log is an error, once however many rows", () => {
    expect(crossCheck(entries, [row("P555555"), row("P555555")]).errors.filter(e => /P555555/.test(e))).toHaveLength(1);
  });
  it("a different age or sex in the files than in the log is an error (a mixed-up code)", () => {
    const r = crossCheck(entries, [row("P482913", "20", "F"), row("P900001", "19", "F")]);
    expect(r.errors.join("|")).toMatch(/P001 \(P482913\): age 20 in the files but 17/);
    expect(r.errors.join("|")).toMatch(/P002 \(P900001\): sex F in the files but M/);
  });
  it("a code in the log with no rows is a warning only (not tested, or on the other phone), not an error", () => {
    const r = crossCheck(entries, [row("P482913")]);
    expect(r.errors).toEqual([]);
    expect(r.warnings.join("|")).toMatch(/P002 \(P900001\)/);
  });
  it("a code like __proto__ cannot reach the object's prototype", () => {
    expect(crossCheck(entries, [row("constructor")]).errors.join("|")).toMatch(/not in the map/);
  });
});

describe("rewriting a file", () => {
  it("replaces the code column and leaves every other cell as it was, including quoted cells with commas and line breaks", () => {
    const csv = 'participant_code,test_key,notes\nP000002,height,"a, b ""c"" \nline two"\nP000001,height,\n';
    const out = relabel(csv, { P000001: "P001", P000002: "P002" });
    expect(out).toContain('P002,height,"a, b ""c"" \nline two"');
    expect(out.split(/\r?\n/)[0]).toBe("participant_code,test_key,notes");
    expect(out).toContain("P001,height,");
  });
  it("a blank participant_code cell is carried over, not an error", () => {
    expect(relabel("participant_code,x\n,1\nP000001,2\n", { P000001: "P001" })).toContain(",1");
  });
  it("a code with no mapping is an error, not a silent pass", () => {
    expect(() => relabel("participant_code,x\nP000009,1\n", { P000001: "P001" })).toThrow(/P000009/);
  });
});

describe("the command line", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fids-")),
    tool = path.resolve(import.meta.dirname, "../../tools/validation/field_ids.mjs");
  const w = (/** @type {string} */ n, /** @type {string} */ t) => {
    const p = path.join(dir, n);
    fs.writeFileSync(p, t);
    return p;
  };
  it("writes <name>_ids.csv for both files when the check passes, and writes nothing when it does not", () => {
    const map = w("map.csv", MAP),
      res = w("results.csv", "participant_code,age_years,gender\nP482913,17,F\n"),
      ref = w("reference.csv", "participant_code,test_key\nP482913,height\n");
    const ok = spawnSync("node", [tool, "--map", map, "--results", res, "--reference", ref], { encoding: "utf8" });
    expect(ok.status).toBe(0);
    expect(fs.readFileSync(path.join(dir, "results_ids.csv"), "utf8")).toContain("P001,17,F");
    const bad = w("bad.csv", "participant_code,age_years,gender\nP777777,17,F\n");
    const r = spawnSync("node", [tool, "--map", map, "--results", bad], { encoding: "utf8" });
    expect([r.status, fs.existsSync(path.join(dir, "bad_ids.csv"))]).toEqual([1, false]);
    expect(r.stderr).toMatch(/not in the map/);
  });
  it("with missing arguments it prints the usage and exits 2", () => {
    expect(spawnSync("node", [tool], { encoding: "utf8" }).status).toBe(2);
  });
});
