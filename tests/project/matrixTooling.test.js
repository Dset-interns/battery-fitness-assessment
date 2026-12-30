// The check of the requirements list: "Done" must be earned (tools/requirements/matrix.mjs).
import { describe, it, expect } from "vitest";
import {
  validateRows,
  renderMarkdown,
  totals,
  familyOf,
  passedTitles,
  pytestNamesOf,
  sortRows,
} from "../../tools/requirements/matrix.mjs";

const ctx = (over = {}) => ({
  /** @param {string} p */
  exists: p => ["a.js", "docs/test-evidence/x.md"].includes(p),
  lineCount: () => 10,
  passedTitles: ["suite > counts reps"],
  pytestNames: ["test_sync_ok"],
  evidenceExists: (/** @type {string} */ p) => p === "docs/test-evidence/x.md",
  ...over,
});
const row = (o = {}) => ({
  id: "K-1.1",
  source: "KHOJ",
  clause: "Test 1",
  text: "t",
  secondHand: false,
  code: ["a.js:3"],
  tests: ["counts reps"],
  status: "Done",
  tier: "scored",
  evidence: "ok",
  see: [],
  ...o,
});

describe("matrix validation: Done must be earned", () => {
  it("accepts a Done row whose test passes", () => {
    expect(validateRows([row()], ctx())).toEqual([]);
  });
  it("accepts a Done row backed by a pytest function", () => {
    expect(validateRows([row({ tests: ["test_sync_ok"] })], ctx())).toEqual([]);
  });
  it("rejects Done when the named test does not exist or did not pass", () => {
    expect(validateRows([row({ tests: ["no such test"] })], ctx())[0]).toMatch(/no passing test contains/);
  });
  it("rejects Done with no test and no manual evidence", () => {
    expect(validateRows([row({ tests: [] })], ctx())[0]).toMatch(/needs a passing test/);
  });
  it("accepts Done with a recorded manual check", () => {
    expect(validateRows([row({ tests: [], manual: "docs/test-evidence/x.md" })], ctx())).toEqual([]);
    expect(validateRows([row({ tests: [], manual: "docs/test-evidence/missing.md" })], ctx()).join()).toMatch(
      /manual evidence file missing/,
    );
  });
  it("rejects a code path that does not exist, and a line past the end of the file", () => {
    expect(validateRows([row({ code: ["nope.js"] })], ctx()).join()).toMatch(/does not exist/);
    expect(validateRows([row({ code: ["a.js:99"] })], ctx()).join()).toMatch(/past the end/);
  });
  it("only the iPhone build may be Deferred", () => {
    expect(
      validateRows(
        [row({ status: "Deferred", tests: [], code: [], text: "analytics", evidence: "later" })],
        ctx(),
      ).join(),
    ).toMatch(/only the iPhone/);
    expect(
      validateRows(
        [row({ status: "Deferred", tests: [], code: [], text: "iPhone build", evidence: "Mac needed" })],
        ctx(),
      ),
    ).toEqual([]);
  });
  it("a second-hand row must say so in its evidence", () => {
    expect(
      validateRows(
        [row({ secondHand: true, status: "Missing", tests: [], code: [], evidence: "not built" })],
        ctx(),
      ).join(),
    ).toMatch(/SECOND-HAND/);
  });
  it("rejects duplicate ids, bad statuses and missing fields", () => {
    const p = validateRows(
      [row(), row(), row({ id: "K-1.2", status: "Finished" }), row({ id: "K-1.3", text: "" })],
      ctx(),
    ).join(" | ");
    expect(p).toMatch(/duplicate id/);
    expect(p).toMatch(/not one of/);
    expect(p).toMatch(/missing "text"/);
  });
});

describe("matrix rendering and totals", () => {
  const rows = [
    row(),
    row({ id: "R-C01", status: "Missing", tests: [], code: [], evidence: "x" }),
    row({ id: "CN-7.1", secondHand: true, status: "Partly", evidence: "SECOND-HAND: x" }),
  ];
  it("assigns families", () => {
    expect(["R-C01", "K-9.3", "CN-7.1", "FSR-2.1", "U-VID.2", "S-TEST.1"].map(familyOf)).toEqual([
      "R",
      "K",
      "CN",
      "FSR",
      "U",
      "S",
    ]);
  });
  it("counts statuses overall and per family", () => {
    const t = totals(rows);
    expect(t.all).toMatchObject({ Done: 1, Partly: 1, Missing: 1 });
    expect(t.by.CN.Partly).toBe(1);
  });
  it("renders every row once, with the totals line and the second-hand note", () => {
    const md = renderMarkdown(rows);
    for (const r of rows) expect(md.split(`| ${r.id} |`).length - 1).toBe(1);
    expect(md).toMatch(/3 rows\. Done 1/);
    expect(md).toMatch(/1 rows come from the Concept Note/);
  });
  it("escapes pipes so a table cell cannot break", () => {
    expect(renderMarkdown([row({ text: "a | b" })])).toContain("a \\| b");
  });
  it("sorts by family then naturally by number", () => {
    expect(
      sortRows([row({ id: "K-10.1" }), row({ id: "R-C02" }), row({ id: "K-2.1" }), row({ id: "R-C01" })]).map(
        r => r.id,
      ),
    ).toEqual(["R-C01", "R-C02", "K-2.1", "K-10.1"]);
  });
  it("reads passed titles from Vitest JSON and test names from pytest text", () => {
    expect(
      passedTitles({
        testResults: [
          {
            assertionResults: [
              { status: "passed", fullName: "a b" },
              { status: "failed", fullName: "c" },
            ],
          },
        ],
      }),
    ).toEqual(["a b"]);
    expect(pytestNamesOf("def test_one():\n  pass\ndef helper():\n  pass\ndef test_two(client):\n  pass")).toEqual([
      "test_one",
      "test_two",
    ]);
  });
});

describe("priority tiers", () => {
  /** @param {string} id @param {string} tier @param {string} status */
  const tierRow = (id, tier, status) => ({
    id,
    source: "x",
    clause: "y",
    text: "t",
    secondHand: false,
    code: [],
    tests: [],
    status,
    tier,
    evidence: "e",
  });
  it("counts the statuses of each tier", async () => {
    const { tierTotals } = await import("../../tools/requirements/matrix.mjs");
    const t = tierTotals([
      tierRow("A-1", "blocker", "Done"),
      tierRow("A-2", "blocker", "Missing"),
      tierRow("A-3", "scored", "Partly"),
      tierRow("A-4", "info", "N/A"),
    ]);
    expect([t.blocker.Done, t.blocker.Missing, t.scored.Partly, t.info["N/A"], t.nice.Done]).toEqual([1, 1, 1, 1, 0]);
  });
  it("rejects a row with no tier, an unknown tier, or info on a row that is not N/A", async () => {
    const { validateRows } = await import("../../tools/requirements/matrix.mjs");
    const ctx = {
      exists: () => true,
      lineCount: () => 100,
      passedTitles: [],
      pytestNames: [],
      evidenceExists: () => true,
    };
    const bad = validateRows(
      [
        tierRow("A-1", /** @type {any} */ (undefined), "Partly"),
        tierRow("A-2", "urgent", "Partly"),
        tierRow("A-3", "info", "Partly"),
        tierRow("A-4", "scored", "N/A"),
      ],
      ctx,
    );
    expect(bad.filter(p => /tier/.test(p))).toHaveLength(4);
  });
  it("every row of the real matrix has a tier", async () => {
    const fs = await import("node:fs");
    const rows = JSON.parse(
      fs.readFileSync(new URL("../../docs/requirements/requirements.json", import.meta.url), "utf8"),
    );
    expect(
      rows.filter((/** @type {{ tier: string }} */ r) => !["blocker", "scored", "nice", "info"].includes(r.tier)),
    ).toEqual([]);
  });
});
