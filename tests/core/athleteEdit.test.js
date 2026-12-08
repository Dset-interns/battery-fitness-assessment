// Editing an athlete's details with an audit trail (who, when, old to new). Owner decision 8 Dec 2026: never for recorded results.
import { describe, it, expect } from "vitest";
import { athleteChanges, applyAthleteEdit, EDITABLE_FIELDS } from "@src/core/athleteEdit.js";

const ATH = { id: 7, name: "Test Adult", age: 20, gender: "F", school: "Synthetic School", idType: "LOCAL", externalId: "", date: "2026-12-05", consent: { v: 2 }, motherCm: 160 };

describe("athlete edit: each change is recorded with who, when and old to new", () => {
  it("one entry per changed field, in the fixed order, with the time and the assessor", () => {
    const next = applyAthleteEdit(ATH, { age: 21, name: "Test Adult B" }, 1000, "Assessor A");
    expect(next?.edits).toEqual([
      { at: 1000, by: "Assessor A", field: "name", from: "Test Adult", to: "Test Adult B" },
      { at: 1000, by: "Assessor A", field: "age", from: 20, to: 21 },
    ]);
  });
  it("nothing changed: no new record and no audit entry (null)", () => {
    expect(applyAthleteEdit(ATH, { name: "Test Adult", age: 20 }, 1, "A")).toBeNull();
  });
  it("earlier entries are kept and the new ones are added after them (the trail is never rewritten)", () => {
    const first = /** @type {any} */ (applyAthleteEdit(ATH, { age: 21 }, 1, "A"));
    const second = /** @type {any} */ (applyAthleteEdit(first, { age: 22 }, 2, "B"));
    expect(second.edits.map((/** @type {any} */ e) => [e.at, e.by, e.from, e.to])).toEqual([[1, "A", 20, 21], [2, "B", 21, 22]]);
  });
  it("what is not an editable field (the id, the consent, the parents' heights, results) is never changed by an edit", () => {
    const next = /** @type {any} */ (applyAthleteEdit(ATH, { id: 99, consent: null, motherCm: 1, results: { x: 1 }, school: "Other School" }, 1, "A"));
    expect([next.id, next.consent, next.motherCm, next.results, next.school]).toEqual([7, { v: 2 }, 160, undefined, "Other School"]);
    expect(next.edits.map((/** @type {any} */ e) => e.field)).toEqual(["school"]);
  });
  it("the original record is not mutated", () => {
    const copy = JSON.parse(JSON.stringify(ATH));
    applyAthleteEdit(ATH, { age: 25 }, 1, "A");
    expect(ATH).toEqual(copy);
  });
  it("a missing assessor name is recorded as an empty string, not undefined", () => {
    expect(athleteChanges(ATH, { ...ATH, age: 21 }, 1, /** @type {any} */ (undefined))[0].by).toBe("");
  });
  it("the editable fields are the details of the registration form only", () => {
    expect([...EDITABLE_FIELDS]).toEqual(["name", "age", "gender", "school", "idType", "externalId", "date"]);
  });
});
