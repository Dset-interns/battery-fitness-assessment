// The four shuttle legs and the total on the report card, in the PDF and in the pilot CSV (owner decision 2 Dec).
import { appText } from "../../helpers/source.js";
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { legRows, legsCell, validLegs } from "@src/report/legs.js";
import { present } from "../../helpers/narrow.js";
import { resultRows, RESULT_COLUMNS } from "@src/report/pilotCsv.js";
import { toCsv } from "@src/report/csv.js";

const page = appText();

describe("validLegs", () => {
  it("accepts four positive finite numbers", () => {
    expect(validLegs([2.7, 2.71, 2.69, 2.73])).toBe(true);
  });
  it("rejects anything else: not four, a zero, a negative, NaN, a string, not an array, null", () => {
    for (const bad of [
      [2.7, 2.7, 2.7],
      [2.7, 2.7, 2.7, 2.7, 2.7],
      [2.7, 0, 2.7, 2.7],
      [2.7, -1, 2.7, 2.7],
      [2.7, NaN, 2.7, 2.7],
      ["2.7", 2.7, 2.7, 2.7],
      null,
      undefined,
      "2.7,2.7",
      {},
    ])
      expect(validLegs(bad)).toBe(false);
  });
});

describe("legRows", () => {
  it("gives four rows with the leg number, the direction and the time to two decimals, then the total", () => {
    const r = present(legRows([2.7, 2.71, 2.69, 2.73]));
    expect(r.legs.map(l => [l.n, l.out, l.time])).toEqual([
      [1, true, "2.70"],
      [2, false, "2.71"],
      [3, true, "2.69"],
      [4, false, "2.73"],
    ]);
    expect(r.total).toBe("10.83");
  });
  it("the total is the sum of the legs as recorded (to two decimals)", () => {
    fc.assert(
      fc.property(fc.array(fc.double({ min: 1.5, max: 6, noNaN: true }), { minLength: 4, maxLength: 4 }), legs => {
        const r = present(legRows(legs));
        return Math.abs(+r.total - legs.reduce((a, b) => a + b, 0)) < 0.0051;
      }),
      { numRuns: 100 },
    );
  });
  it("is null when the legs are not usable, so a result without legs shows nothing", () => {
    expect(legRows(null)).toBeNull();
    expect(legRows([1, 2])).toBeNull();
  });
});

describe("legsCell (the CSV cell)", () => {
  it("joins the four legs with a plus, to two decimals", () => {
    expect(legsCell([2.7, 2.71, 2.69, 2.7345])).toBe("2.70+2.71+2.69+2.73");
  });
  it("is empty without usable legs", () => {
    expect(legsCell(undefined)).toBe("");
    expect(legsCell([1, 2, 3])).toBe("");
  });
});

describe("the pilot CSV", () => {
  /** @type {import("@src/report/pilotCsv.js").ExportInput} */
  const input = {
    athletes: [{ id: 7, age: 15, gender: "F" }],
    cellKey: (a, t) => `${a}:${t}`,
    testKeys: ["shuttle_run"],
    sessionDate: "2026-12-05",
    profileId: "KHOJ_2026",
    build: "b",
    permitted: () => 1,
    results: {
      "7:shuttle_run": {
        valid: true,
        value: 10.83,
        unit: "s",
        confidence: "AMBER",
        method: "x",
        legs: [2.7, 2.71, 2.69, 2.73],
      },
    },
  };
  it("has a legs_s column with the four legs for the shuttle", () => {
    expect(RESULT_COLUMNS).toContain("legs_s");
    expect(resultRows(input)[0].legs_s).toBe("2.70+2.71+2.69+2.73");
    expect(toCsv(RESULT_COLUMNS, resultRows(input))).toContain("2.70+2.71+2.69+2.73");
  });
  it("is empty for a test that has no legs", () => {
    const r = resultRows({
      ...input,
      results: { "7:shuttle_run": { valid: true, value: 6, unit: "s", confidence: "GREEN", method: "x" } },
    });
    expect(r[0].legs_s).toBe("");
  });
});

describe("the report card and the PDF (page wiring: both use recordBody)", () => {
  it("carries the legs of the shown shuttle result through adaptResult", () => {
    expect(page).toMatch(/legs: te\.id === "shuttle" && validLegs\(r\.legs\) \? r\.legs : null/);
  });
  it("shows a box with the four legs and the total, titled in both languages, on the report card that the PDF is printed from", () => {
    expect(page).toMatch(/4 × 10 m shuttle: the four legs/);
    expect(page).toMatch(/4 × 10 मी शटल: चारों चरण/);
    expect(page).toMatch(/\$\{shuttleLegsBox\(a\)\}/);
  });
  it("prints each leg with its direction in both languages", () => {
    expect(page).toMatch(/to the far line/);
    expect(page).toMatch(/दूर की रेखा तक/);
    expect(page).toMatch(/back to the start line/);
    expect(page).toMatch(/वापस शुरुआती रेखा तक/);
  });
});
